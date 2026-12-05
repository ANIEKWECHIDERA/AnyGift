import test from "node:test";
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
test("bounded genuine JWT capacity stress at 3, 10, 25 and 50 with both organiser modes",{timeout:600000},async t=>{
 // Token-grant setup is paced, not a provider-limit override. All 60 candidates
 // have confirmed fictional identities and independently issued Auth JWTs.
 const f=await membershipFixture(61,{pace:2100}),measurements=[];
 try{for(const limit of [3,10,25,50])for(const participates of [false,true])await t.test(`capacity ${limit}; organiser ${participates?"participating":"organising only"}`,async()=>{
  const e=await f.make({participant_limit:limit,organiser_participates:participates}),link=await f.invite(e),candidates=f.users.slice(1,limit===50?61:limit+5);
  let cursor=0,conflicts=0;const outcomes=[],latencies=[],start=performance.now();
  await Promise.all(Array.from({length:4},async()=>{while(cursor<candidates.length){const user=candidates[cursor++];let outcome;
   for(let retry=0;retry<200;retry++){
    const v=(await f.view(e)).version,began=performance.now(),r=await f.join(user,e,link,v);latencies.push(performance.now()-began);
    if(r.error?.code==="40001"){conflicts++;continue;}
    if(!r.error)outcome="accepted";else if(r.error.code==="P1006")outcome="capacity";
    else assert.fail(`Unrelated stress failure: ${r.error.code||"transport/auth/pool/timeout"}`);
    break;
   }
   assert.ok(outcome,"CAS retry bound was not exhausted");outcomes.push(outcome);
  }}));
  const state=f.invariant(e),expected=limit-(participates?1:0);
  assert.equal(state.occupied,limit);assert.equal(state.members,expected+1);assert.equal(outcomes.filter(x=>x==="accepted").length,expected);assert.equal(outcomes.filter(x=>x==="capacity").length,candidates.length-expected);
  assert.equal(sql(`select count(*) from public.join_requests where event_id=${literal(e.id)};`),"0");assert.equal(sql(`select status from public.invitations where id=${literal(link.invitation.id)};`),"active");
  const ownerPlaces=sql(`select count(*) from public.event_members where event_id=${literal(e.id)} and is_organiser and is_participant and membership_status='accepted';`);assert.equal(Number(ownerPlaces),participates?1:0);
  latencies.sort((a,b)=>a-b);const row={limit,organiser_participates:participates,eligible_attempts:candidates.length,workers:4,accepted:expected,capacity_rejected:candidates.length-expected,version_retries:conflicts,other_failures:0,occupied:state.occupied,members:state.members,duration_ms:Math.round(performance.now()-start),rpc_p50_ms:Math.round(latencies[Math.floor(latencies.length*.5)]),rpc_p95_ms:Math.round(latencies[Math.floor(latencies.length*.95)])};measurements.push(row);console.log(JSON.stringify(row));
 });
 const sample=f.owned.at(-1);
 const plans=sql(`explain (analyze,buffers,format json) select count(*) from public.event_members where event_id=${literal(sample)} and is_participant and membership_status='accepted' and approval_status in ('approved','not_required');`);
 mkdirSync("test-results/task-3-6-capacity-regression",{recursive:true});writeFileSync("test-results/task-3-6-capacity-regression/capacity-results.json",JSON.stringify({measured_at:new Date().toISOString(),environment:"Local Docker Desktop; RPC latency includes HTTP, not Auth setup or context reads",results:measurements,occupancy_query_plan:JSON.parse(plans)},null,2)+"\n");
 }finally{await f.cleanup();}
});
