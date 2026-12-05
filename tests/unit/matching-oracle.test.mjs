import test from "node:test";
import assert from "node:assert/strict";
import {searchKernel} from "../../src/features/matching/kernel.ts";
import {validateCandidate} from "../../src/features/matching/validation.ts";
import {matchingCase,testRandom,oracle} from "../support/matching-cases.mjs";
const policy={randomAttempts:0,exactNodes:100000,milliseconds:10000};
test("all three/four-person directed exclusion graphs agree with an independent permutation oracle",()=>{
 let compared=0,unique=0,multiple=0,impossible=0;
 for(const n of [3,4]){const edges=[];for(let g=0;g<n;g++)for(let r=0;r<n;r++)if(g!==r)edges.push([g,r]);for(let mask=0;mask<2**edges.length;mask++){
  const input=matchingCase(n,(g,r)=>Boolean(mask&(1<<edges.findIndex(([a,b])=>a===g&&b===r)))),count=oracle(input),result=searchKernel(input,policy,{integer:testRandom(mask+1),now:()=>0});assert.equal(result.outcome,count?"FEASIBLE":"IMPOSSIBLE",`Oracle mismatch at size ${n} graph ${mask}`);if(count)assert.ok(validateCandidate(input,result.candidate));if(count===1)unique++;else if(count>1)multiple++;else impossible++;compared++;
 }}console.log(JSON.stringify({oracleGraphs:compared,unique,multiple,impossible,unresolved:0}));
});
test("larger small-roster sparse/dense/mutual graphs agree with exhaustive enumeration",()=>{let compared=0;for(const n of [5,6,7])for(let seed=1;seed<=40;seed++){const random=testRandom(seed*127+n),threshold=[20,50,80,95][seed%4],cache=new Map(),input=matchingCase(n,(g,r)=>{const key=seed%5===0?[Math.min(g,r),Math.max(g,r)].join():[g,r].join();if(!cache.has(key))cache.set(key,random(100)<threshold);return cache.get(key);}),count=oracle(input),result=searchKernel(input,policy,{integer:testRandom(seed),now:()=>0});assert.equal(result.outcome,count?"FEASIBLE":"IMPOSSIBLE");if(count)assert.ok(validateCandidate(input,result.candidate));compared++;}console.log(JSON.stringify({largerOracleGraphs:compared,unresolved:0}));});
