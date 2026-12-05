import test from "node:test";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {randomUUID} from "node:crypto";
import {Worker} from "node:worker_threads";
import {searchKernel,shuffle} from "../../src/features/matching/kernel.ts";
import {solveMatching} from "../../src/features/matching/engine.ts";
import {validateCandidate} from "../../src/features/matching/validation.ts";
import {executeFeasibility,reserveFeasibility,watchFeasibilityWorker} from "../../src/features/matching/execution.ts";
import {matchingCase,testRandom,oracle,branchPressure} from "../support/matching-cases.mjs";
const policy={randomAttempts:0,exactNodes:100000,milliseconds:10000};
const exact=(input,seed=1,overrides={})=>searchKernel(input,{...policy,...overrides},{integer:testRandom(seed),now:()=>0});
test("matching input bounds and canonical event/roster/exclusion identity",()=>{
 const good=matchingCase(3);
 for(const input of [null,{},matchingCase(0),matchingCase(2),matchingCase(51),{...good,memberIds:[good.memberIds[0],,good.memberIds[2]]},{...good,eventId:"not-an-event"},{...good,memberIds:[...good.memberIds.slice(0,2),good.memberIds[0]]},{...good,seed:1},{...good,exclusions:[{giverId:good.memberIds[0],recipientId:good.memberIds[0]}]},{...good,exclusions:[{giverId:randomUUID(),recipientId:good.memberIds[1]}]},{...good,exclusions:Array(2451).fill({giverId:good.memberIds[0],recipientId:good.memberIds[1]})},{...good,exclusions:[{giverId:good.memberIds[0],recipientId:good.memberIds[1]},{giverId:good.memberIds[0],recipientId:good.memberIds[1]}]}])assert.equal(exact(input).outcome,"INVALID_INPUT");
});
for(let n=3;n<=50;n++)test(`exact matching independently validates the complete ${n}-member roster`,()=>{const input=matchingCase(n),r=exact(input,n);assert.equal(r.outcome,"FEASIBLE");assert.equal(validateCandidate(input,r.candidate),true);});
test("six participants may form two independent three-cycles",()=>{const input=matchingCase(6,(g,r)=>r===(g%3===2?g-2:g+1)),r=exact(input);assert.equal(r.outcome,"FEASIBLE");assert.equal(validateCandidate(input,r.candidate),true);assert.equal(oracle(input),1);});
test("directional versus mutual exclusions retain their distinct meaning",()=>{const input=matchingCase(5);input.exclusions=[{giverId:input.memberIds[0],recipientId:input.memberIds[1]}];assert.equal(validateCandidate(input,exact(input).candidate),true);input.exclusions.push({giverId:input.memberIds[1],recipientId:input.memberIds[0]});assert.equal(validateCandidate(input,exact(input).candidate),true);});
test("malformed candidates fail the independent validator",()=>{
 const input=matchingCase(4),valid=exact(input).candidate;assert.ok(validateCandidate(input,valid));
 for(const value of [null,[],valid.slice(1),[...valid,valid[0]],[{...valid[0],giverId:randomUUID()},...valid.slice(1)],[{...valid[0],recipientId:valid[0].giverId},...valid.slice(1)],[valid[1],...valid.slice(1)],valid.map((e,i)=>i===1?{...e,recipientId:valid[0].recipientId}:e),valid.map(e=>({...e,debug:true}))])assert.equal(validateCandidate(input,value),false);
 const ids=input.memberIds;assert.equal(validateCandidate(input,[{giverId:ids[0],recipientId:ids[1]},{giverId:ids[1],recipientId:ids[0]},{giverId:ids[2],recipientId:ids[3]},{giverId:ids[3],recipientId:ids[2]}]),false);
 assert.equal(validateCandidate({...input,exclusions:[valid[0]]},valid),false);
});
test("empty domains, empty incoming sets, Hall failure and reciprocal impossibility have sound distinct proofs",()=>{
 assert.equal(exact(matchingCase(50,()=>false)).outcome,"IMPOSSIBLE");
 assert.equal(exact(matchingCase(4,(g)=>g!==0)).diagnostic,"NO_OUTGOING_EDGES");
 assert.equal(exact(matchingCase(4,(_,r)=>r!==0)).diagnostic,"NO_INCOMING_EDGES");
 assert.equal(exact(matchingCase(5,(g,r)=>g<3?r>=3:r<3)).diagnostic,"NO_PERFECT_MATCHING");
 const input=matchingCase(4,(g,r)=>Math.floor(g/2)===Math.floor(r/2));assert.equal(exact(input).diagnostic,"RECIPROCAL_CONSTRAINTS");assert.equal(oracle(input),0);
});
test("budget exhaustion cannot masquerade as an impossibility proof",()=>{
 const input=matchingCase(4,(g,r)=>Math.floor(g/2)===Math.floor(r/2));assert.equal(exact(input,1,{exactNodes:1}).outcome,"SEARCH_LIMIT_REACHED");assert.equal(exact(input,1,{exactNodes:3}).outcome,"IMPOSSIBLE");
 assert.equal(exact(matchingCase(3),1,{exactNodes:0}).outcome,"SEARCH_LIMIT_REACHED");assert.equal(exact(matchingCase(3),1,{milliseconds:0}).outcome,"SEARCH_LIMIT_REACHED");
 let clock=0;assert.equal(searchKernel(matchingCase(50),{...policy,randomAttempts:128,milliseconds:1},{integer:testRandom(),now:()=>clock++}).outcome,"SEARCH_LIMIT_REACHED");
 assert.equal(searchKernel(matchingCase(3),policy,{integer:testRandom(),now:()=>0,aborted:()=>true}).outcome,"SEARCH_LIMIT_REACHED");
 assert.equal(searchKernel(matchingCase(3),{...policy,randomAttempts:1},{integer:()=>NaN,now:()=>0}).outcome,"INTERNAL_ERROR");
});
test("failed random sampling falls back to exact search rather than false impossibility",()=>{const input=matchingCase(3),r=searchKernel(input,{...policy,randomAttempts:2},{integer:max=>max-1,now:()=>0});assert.equal(r.outcome,"FEASIBLE");assert.equal(r.metrics.randomAttempts,2);assert.equal(r.metrics.path,"exact");});
test("Fisher-Yates bounded choices enumerate every small permutation exactly once",()=>{
 const observed=new Set();for(let a=0;a<4;a++)for(let b=0;b<3;b++)for(let c=0;c<2;c++){let i=0;const values=[a,b,c],bounds=[];const r=shuffle([0,1,2,3],maximum=>{bounds.push(maximum);return values[i++];});assert.deepEqual(bounds,[4,3,2]);observed.add(r.join());}assert.equal(observed.size,24);
 assert.throws(()=>shuffle([1,2,3],max=>max));
});
test("production randomness observations validate candidates without flaky frequency assertions",()=>{const input=matchingCase(20),observed=new Set();for(let i=0;i<32;i++){const r=solveMatching(input);assert.equal(r.outcome,"FEASIBLE");assert.equal(validateCandidate(input,r.candidate),true);observed.add(JSON.stringify(r.candidate));}console.log(JSON.stringify({observation:"cryptographic fixture samples; not a fairness proof",samples:32,distinct:observed.size}));});
test("real worker returns no candidate and leaves the parent event loop responsive",async()=>{let ticks=0;const timer=setInterval(()=>ticks++,1),start=performance.now();try{const result=await executeFeasibility(matchingCase(50));assert.equal(result.outcome,"FEASIBLE");assert.deepEqual(Object.keys(result).sort(),["diagnostic","outcome"]);assert.ok(ticks>0);console.log(JSON.stringify({workerElapsedMs:performance.now()-start,parentHeartbeatTicks:ticks}));}finally{clearInterval(timer);}});
test("real worker cancellation terminates work with an unresolved classification",async()=>{const controller=new AbortController(),pending=executeFeasibility(matchingCase(50),controller.signal);controller.abort();assert.equal((await pending).outcome,"SEARCH_LIMIT_REACHED");});
test("adversarial branching keeps the parent responsive and never declares a forbidden two-cycle feasible",async()=>{let ticks=0;const timer=setInterval(()=>ticks++,1);try{const result=await executeFeasibility(branchPressure(50));assert.ok(["IMPOSSIBLE","SEARCH_LIMIT_REACHED"].includes(result.outcome));assert.ok(ticks>0);}finally{clearInterval(timer);}});
test("hard watchdog actually terminates an isolated CPU-bound test worker",async()=>{const worker=new Worker("for (;;) {}",{eval:true,resourceLimits:{maxOldGenerationSizeMb:16}}),result=await watchFeasibilityWorker(worker,undefined,40);assert.equal(result.outcome,"SEARCH_LIMIT_REACHED");assert.equal(worker.threadId,-1);});
test("per-process concurrency and per-account rate reservations are bounded",()=>{const a=randomUUID(),b=randomUUID(),c=randomUUID(),one=reserveFeasibility(a),two=reserveFeasibility(b);assert.ok(one&&two);assert.equal(reserveFeasibility(c),null);one();two();one();for(let i=0;i<5;i++){const release=reserveFeasibility(a);assert.ok(release);release();}assert.equal(reserveFeasibility(a),null);});
