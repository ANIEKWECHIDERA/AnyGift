import {mkdirSync,writeFileSync} from "node:fs";
import {cpus,platform,release,totalmem} from "node:os";
import {randomInt} from "node:crypto";
import {performance} from "node:perf_hooks";
import assert from "node:assert/strict";
import {solveMatching,productionPolicy} from "../src/features/matching/engine.ts";
import {searchKernel} from "../src/features/matching/kernel.ts";
import {validateCandidate} from "../src/features/matching/validation.ts";
import {executeFeasibility} from "../src/features/matching/execution.ts";
import {matchingCase,branchPressure} from "../tests/support/matching-cases.mjs";
const samples=[];
for(const n of [3,10,25,50])for(const kind of ["none","sparse","moderate","forced_cycle","forced_reciprocal","branch_pressure","budget_control"]){
 const input=kind==="branch_pressure"?branchPressure(n):matchingCase(n,kind==="none"||kind==="budget_control"?undefined:kind==="sparse"?(g,r)=>(g*31+r*17)%100>=5:kind==="moderate"?(g,r)=>(g*31+r*17)%100>=25:kind==="forced_cycle"?(g,r)=>r===(g+1)%n:(g,r)=>g<n-2?r<n-2:r>=n-2);
 const runs=[];for(let repeat=0;repeat<20;repeat++){
  const result=kind==="budget_control"?searchKernel(input,{randomAttempts:0,exactNodes:0,milliseconds:150},{integer:max=>randomInt(max),now:()=>performance.now()}):solveMatching(input);
  if(result.outcome==="FEASIBLE")assert.ok(validateCandidate(input,result.candidate));
  runs.push({outcome:result.outcome,...result.metrics});
 }
 const elapsed=runs.map(r=>r.elapsedMs).sort((a,b)=>a-b);const row={n,kind,repetitions:runs.length,outcomes:Object.fromEntries([...new Set(runs.map(r=>r.outcome))].map(outcome=>[outcome,runs.filter(r=>r.outcome===outcome).length])),medianMs:(elapsed[9]+elapsed[10])/2,p95Ms:elapsed[18],maxMs:elapsed.at(-1),randomAttempts:runs.reduce((s,r)=>s+r.randomAttempts,0),exactInvocations:runs.filter(r=>r.path==="exact").length,exactNodes:runs.reduce((s,r)=>s+r.exactNodes,0),maxNodes:Math.max(...runs.map(r=>r.exactNodes)),policyOverride:kind==="budget_control"};samples.push(row);console.log(JSON.stringify(row));
}
let ticks=0;const heartbeat=setInterval(()=>ticks++,1),workerTimes=[];
try{for(const n of [3,10,25,50]){const start=performance.now(),result=await executeFeasibility(matchingCase(n));assert.equal(result.outcome,"FEASIBLE");workerTimes.push({n,kind:"none",outcome:result.outcome,elapsedMs:performance.now()-start});}const start=performance.now(),result=await executeFeasibility(branchPressure(50));assert.notEqual(result.outcome,"FEASIBLE");workerTimes.push({n:50,kind:"branch_pressure",outcome:result.outcome,elapsedMs:performance.now()-start});}finally{clearInterval(heartbeat);}
const report={recordedAt:new Date().toISOString(),runtime:process.version,hardware:{platform:platform(),release:release(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,ramGiB:totalmem()/1024**3},productionPolicy,workerDeadlineMs:1500,workerTimes,parentHeartbeatTicks:ticks,samples,limitations:"Local observations only; forced budget control is an explicit benchmark-only policy override. Exact fallback is not uniform. No candidates or seeds are exported."};
mkdirSync("artifacts/task-5-2",{recursive:true});writeFileSync("artifacts/task-5-2/matching-benchmark.json",JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify({workerTimes,parentHeartbeatTicks:ticks,artifact:"artifacts/task-5-2/matching-benchmark.json"}));
