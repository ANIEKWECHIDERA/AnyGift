import "server-only";
import {Worker} from "node:worker_threads";
import {join} from "node:path";
import {performance} from "node:perf_hooks";
import type {MatchingInput} from "./input.ts";
import type {Outcome,Diagnostic} from "./kernel.ts";
type SafeResult={outcome:Outcome;diagnostic:Diagnostic};
const state=globalThis as typeof globalThis&{anygiftMatchingExecution?:{active:number;windows:Map<string,{since:number;count:number}>}};
const gate=state.anygiftMatchingExecution??={active:0,windows:new Map()};
export function reserveFeasibility(actor:string):(()=>void)|null{
 const now=performance.now();for(const [id,window] of gate.windows)if(now-window.since>=60000)gate.windows.delete(id);
 const window=gate.windows.get(actor);if(gate.active>=2||(window&&window.count>=6)||(!window&&gate.windows.size>=1000))return null;
 if(window)window.count++;else gate.windows.set(actor,{since:now,count:1});gate.active++;
 let released=false;return()=>{if(!released){released=true;gate.active--;}};
}
export function executeFeasibility(input:MatchingInput,signal?:AbortSignal):Promise<SafeResult>{
 if(signal?.aborted)return Promise.resolve({outcome:"SEARCH_LIMIT_REACHED",diagnostic:"SEARCH_BUDGET"});
 const worker=new Worker(join(process.cwd(),"scripts/matching-worker.mjs"),{workerData:input,execArgv:["--conditions=react-server"],resourceLimits:{maxOldGenerationSizeMb:32,maxYoungGenerationSizeMb:8,stackSizeMb:2}});
 return watchFeasibilityWorker(worker,signal);
}
// Internal watchdog; its test caller uses an isolated busy thread. Application
// requests cannot choose a Worker, script, random source or execution deadline.
export function watchFeasibilityWorker(worker:Worker,signal?:AbortSignal,deadlineMs=1500):Promise<SafeResult>{
 return new Promise(resolve=>{
  let settled=false;
  const finish=(result:SafeResult)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener("abort",abort);void worker.terminate().then(()=>resolve(result),()=>resolve({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"}));};
  const abort=()=>finish({outcome:"SEARCH_LIMIT_REACHED",diagnostic:"SEARCH_BUDGET"});
  const timer=setTimeout(abort,deadlineMs);signal?.addEventListener("abort",abort,{once:true});
  worker.once("message",(message:SafeResult)=>{if(["FEASIBLE","IMPOSSIBLE","SEARCH_LIMIT_REACHED","INVALID_INPUT","INTERNAL_ERROR"].includes(message.outcome)&&["VALID_CONFIGURATION","NO_OUTGOING_EDGES","NO_INCOMING_EDGES","NO_PERFECT_MATCHING","RECIPROCAL_CONSTRAINTS","SEARCH_BUDGET","INVALID_INPUT","INTERNAL_ERROR"].includes(message.diagnostic))finish({outcome:message.outcome,diagnostic:message.diagnostic});else finish({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"});});
  worker.once("error",()=>finish({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"}));
  worker.once("exit",()=>{if(!settled)finish({outcome:"INTERNAL_ERROR",diagnostic:"INTERNAL_ERROR"});});
 });
}
