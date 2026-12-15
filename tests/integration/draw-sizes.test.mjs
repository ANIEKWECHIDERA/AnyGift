import test from "node:test";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {mkdirSync,writeFileSync} from "node:fs";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {drawEnvelope,commitDraw,cleanupDraws,drawFacts} from "../support/draw-fixture.mjs";
import {start as disclosureStart,verify as disclosureVerify,disclose as administrativeDisclose} from "../support/disclosure-fixture.mjs";
import {completeGifting,matchingRead,restriction} from "../support/exclusion-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
test("genuine operational draws at 3, 10, 25 and 50 with both organiser modes",{timeout:600000},async t=>{
 const f=await membershipFixture(51,{pace:2100}),measurements=[];let lastDisclosure=0;
 try{for(const size of [3,10,25,50])for(const participating of [false,true])await t.test(`operational size ${size}; organiser ${participating?"participating":"organising only"}`,async()=>{
  const e=await f.make({participant_limit:size,organiser_participates:participating}),link=await f.invite(e),participants=f.users.slice(1,size+(participating?0:1));
  for(const user of participants)f.ok(await f.join(user,e,link));
  if(participating){const r=await f.workspace(f.owner,e);f.ok(await f.call(f.owner,"save_my_event_name",{p_event_id:e.id,p_expected_version:r.membership.version,p_expected_event_version:r.event_version,p_display_name:"Fictional organiser"}));}
  for(const user of [...participating?[f.owner]:[],...participants])await completeGifting(f,user,e);
  let state=f.ok(await matchingRead(f,e));const ids=state.members.map(m=>m.member_id);
  const change=async(g,r,mutual=false)=>{state=f.ok(await restriction(f,e,g,r,{version:state.event_version,mutual}));};
  if(size===10)await change(ids[0],ids[1]);
  if(size===25)await change(ids[0],ids[1],true);
  if(size===50)for(const r of ids.slice(2))await change(ids[0],r);
  const began=performance.now(),args=await drawEnvelope(f,e),prepared=performance.now(),receipt=f.ok(await commitDraw(f,args)),committed=performance.now();
  const recovery=await drawEnvelope(f,e,{requestId:args.requestId,version:args.expected}),recovered=performance.now();assert.equal(recovery.receipt.completed_at,receipt.completed_at);
  const facts=drawFacts(e);assert.equal(facts.runs,1);assert.equal(facts.roster,size);assert.equal(facts.assignments,size);assert.equal(facts.receipts,1);assert.equal(facts.status,"draw_completed");
  assert.equal(sql(`select count(*) from private.assignments a join private.matching_exclusions x on x.event_id=a.event_id and x.giver_member_id=a.giver_member_id and x.recipient_member_id=a.recipient_member_id where a.event_id=${literal(e.id)};`),"0");
  const actor=participating?f.owner:participants[0],scope=f.ok(await f.call(actor,"my_assignment_availability",{p_event_id:e.id})),revealStart=performance.now();f.ok(await f.call(actor,"reveal_my_assignment",{p_event_id:e.id,p_expected_member:scope.member_id,p_expected_epoch:scope.participation_epoch,p_expected_context:scope.draw_context}));
  const personalRevealMs=performance.now()-revealStart,recipientStart=performance.now();
  const recipient=f.ok(await f.call(actor,"my_recipient_profile",{p_event_id:e.id,p_expected_member:scope.member_id,p_expected_epoch:scope.participation_epoch,p_expected_context:scope.draw_context}));assert.equal(recipient.preferences_available,true);assert.equal(recipient.preferences.gift_preference_mode,"surprise");assert.equal(recipient.preferences.wishlist_items.length,0);const recipientMs=performance.now()-recipientStart;
  let administrativeMs=null;
  if(size===50){const wait=lastDisclosure+61000-Date.now();if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));const x={f,e,owner:f.owner},begin=performance.now();lastDisclosure=Date.now();const authorization=await disclosureVerify(x,await disclosureStart(x)),mapping=f.ok(await administrativeDisclose(x,authorization));administrativeMs=performance.now()-begin;assert.equal(mapping.assignments.length,50);assert.equal(new Set(mapping.assignments.map(row=>row.row)).size,50);assert.equal(new Set(mapping.assignments.map(row=>row.recipient_row)).size,50);assert.equal((await administrativeDisclose(x,authorization)).error?.code,"P5402");assert.equal(sql(`select count(*) from private.assignment_disclosure_audit where event_id=${literal(e.id)};`),"1");}
  measurements.push({size,organiser_participates:participating,exclusions:state.applicable_exclusion_count,prepare_and_worker_ms:prepared-began,commit_rpc_ms:committed-prepared,recovery_rpc_ms:recovered-committed,reveal_rpc_ms:personalRevealMs,recipient_rpc_ms:recipientMs,administrative_disclosure_ms:administrativeMs,total_draw_ms:committed-began});
 });
 mkdirSync("test-results/task-5-4-regression",{recursive:true});writeFileSync("test-results/task-5-4-regression/draw-timings.json",JSON.stringify({environment:"Local Docker Desktop, single observations per size/mode; RPC timings include HTTP and PostgreSQL, not production guarantees",measured_at:new Date().toISOString(),measurements},null,2)+"\n");
 }finally{await cleanupDraws(f);}
});
