import "server-only";
import {Worker} from "node:worker_threads";
import {join} from "node:path";
import type {MatchingInput} from "./input.ts";
import type {Outcome,Diagnostic} from "./kernel.ts";
import {validateCandidate,type CandidateEdge} from "./validation.ts";
type CandidateResult={outcome:Outcome;diagnostic:Diagnostic;candidate?:CandidateEdge[]};
// A separate fixed script and parent-side validator keep informational workers
// candidate-free. No HTTP parameter can select this execution path or policy.
export function executeDrawCandidate(input:MatchingInput,signal?:AbortSignal):Promise<CandidateResult>{
 if(signal?.aborted)return Promise.resolve({outcome:"SEARCH_LIMIT_REACHED",diagnostic:"SEARCH_BUDGET"});
 const worker=new Worker(join(process.cwd(),"scripts/draw-candidate-worker.mjs"),{workerData:input,execArgv:["--conditions=react-server"],resourceLimits:{maxOldGenerationSizeMb:32,maxYoungGenerationSizeMb:8,stackSizeMb:2}});
 return watchCandidateWorker(worker,input,signal);
}
// Internal test adapter, like the informational watchdog. The production
// constructor above fixes the script, input source and 1,500 ms deadline.
export function watchCandidateWorker(worker:Worker,input:MatchingInput,signal?:AbortSignal,deadlineMs=1500):Promise<CandidateResult>{
 return new Promise(resolve=>{
  let settled=false;
  const finish=(result:CandidateResult)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener("abort",abort);void worker.terminate().then(()=>resolve(result),()=>resolve({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"}));};
  const abort=()=>finish({outcome:"SEARCH_LIMIT_REACHED",diagnostic:"SEARCH_BUDGET"});
  const timer=setTimeout(abort,deadlineMs);signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)abort();
  worker.once("message",(value:unknown)=>{
   if(!value||typeof value!=="object"){finish({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"});return;}
   const result=value as CandidateResult;
   if(result.outcome==="FEASIBLE"&&result.diagnostic==="VALID_CONFIGURATION"&&validateCandidate(input,result.candidate)){finish({outcome:result.outcome,diagnostic:result.diagnostic,candidate:result.candidate});return;}
   if(["IMPOSSIBLE","SEARCH_LIMIT_REACHED","INVALID_INPUT","INTERNAL_ERROR"].includes(result.outcome)&&["NO_OUTGOING_EDGES","NO_INCOMING_EDGES","NO_PERFECT_MATCHING","RECIPROCAL_CONSTRAINTS","SEARCH_BUDGET","INVALID_INPUT","INTERNAL_ERROR"].includes(result.diagnostic)&&result.candidate===undefined){finish({outcome:result.outcome,diagnostic:result.diagnostic});return;}
   finish({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"});
  });
  worker.once("error",()=>finish({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"}));
  worker.once("exit",()=>{if(!settled)finish({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"});});
 });
}
