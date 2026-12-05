import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {registrationSql as sql,literal,concurrentOnEvent} from "../support/registration-concurrency.mjs";
import {heldReadinessChange} from "../support/readiness-snapshot.mjs";
import {matchingRead,restriction,exclusionEvent,cleanupExclusions,completeGifting} from "../support/exclusion-fixture.mjs";
import {assembly,independentSql} from "../support/assignment-fixture.mjs";
test("genuine exclusion JWT boundaries, retained lifecycle, coherent snapshots and parent-lock concurrency",async t=>{
 const f=await membershipFixture(6),[owner,a,b,c,,other]=f.users;
 const read=async(e,user=owner)=>f.ok(await matchingRead(f,e,user));
 const change=async(e,g,r,options={})=>restriction(f,e,g,r,{version:(await f.view(e)).version,...options});
 const members=async e=>(await read(e)).members.map(m=>m.member_id);
 try{
 await t.test("directional and mutual additions/removals are atomic, honest no-ops and versioned",async()=>{
  const {e}=await exclusionEvent(f),[g,r]=await members(e),before=await read(e);let x=f.ok(await change(e,g,r));assert.equal(x.changed_count,1);assert.equal(x.event_version,before.event_version+1);assert.equal(x.applicable_exclusion_count,1);
  x=f.ok(await change(e,g,r,{mutual:true}));assert.equal(x.changed_count,1);assert.equal(x.applicable_exclusion_count,2);const version=x.event_version;
  x=f.ok(await change(e,g,r,{mutual:true}));assert.equal(x.changed_count,0);assert.equal(x.event_version,version);
  assert.equal((await change(e,g,r,{action:"remove",mutual:true,version:before.event_version})).error.code,"40001");
  x=f.ok(await change(e,g,r,{action:"remove",mutual:true}));assert.equal(x.changed_count,2);assert.equal(x.applicable_exclusion_count,0);const final=x.event_version;x=f.ok(await change(e,g,r,{action:"remove",mutual:true}));assert.equal(x.changed_count,0);assert.equal(x.event_version,final);
 });
 await t.test("the entire accepted roster includes account and gifting blockers; no Auth/contact/preference data is projected",async()=>{
  const {e}=await exclusionEvent(f),before=await read(e);assert.equal(before.registered_count,3);assert.equal(before.preliminary_ready,false);
  sql(`update public.profiles set account_status='suspended' where id=${literal(a.id)};`);try{const x=await read(e);assert.equal(x.registered_count,3);assert.equal(x.input_context,before.input_context);assert.equal(x.event_version,before.event_version);assert.equal(x.preliminary_ready,false);}finally{sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);}
  const json=JSON.stringify(await read(e));for(const u of f.users)assert.ok(!json.includes(u.id));for(const forbidden of ["email","phone","wishlist","personal_note","account_status","recipient_assignment","active_draw_id"])assert.ok(!json.includes(forbidden));
 });
 await t.test("removed/withdrawn restrictions persist and reapply after legitimate account-bound rejoining",async()=>{
  const {e}=await exclusionEvent(f),ma=(await f.workspace(a,e)).membership,mb=(await f.workspace(b,e)).membership;f.ok(await change(e,ma.id,mb.id));f.ok(await f.withdraw(a,e,ma));let x=await read(e);assert.equal(x.registered_count,2);assert.equal(x.applicable_exclusion_count,0);assert.equal(x.exclusions.length,1);assert.equal(x.exclusions[0].applicable,false);
  assert.equal((await change(e,ma.id,mb.id)).error.code,"22023");const m=(await f.workspace(a,e)).membership,grant=f.ok(await f.authorise(e,m));f.ok(await f.accept(a,e,m,grant));x=await read(e);assert.equal(x.applicable_exclusion_count,1);assert.equal(x.registered_count,3);
  f.ok(await f.remove(e,(await f.workspace(a,e)).membership));x=await read(e);assert.equal(x.exclusions[0].applicable,false);f.ok(await change(e,ma.id,mb.id,{action:"remove"}));assert.equal((await read(e)).exclusions.length,0);
 });
 await t.test("participating organiser restrictions pause and resume with the same retained membership",async()=>{
  const {e}=await exclusionEvent(f,{participating:true}),rows=(await read(e)).members,g=rows.find(m=>m.is_organiser).member_id,r=rows.find(m=>!m.is_organiser).member_id;f.ok(await change(e,g,r));
  for(const participates of [false,true]){f.ok(await f.call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:(await f.view(e)).version,p_patch:{organiser_participates:participates}}));const x=await read(e);assert.equal(x.registered_count,participates?4:3);assert.equal(x.applicable_exclusion_count,participates?1:0);assert.equal(x.exclusions.length,1);}
 });
 await t.test("anonymous, participants, unrelated owners, service and inactive owners cannot inspect/manage raw relationships",async()=>{
  const {e}=await exclusionEvent(f),[g,r]=await members(e);for(const user of [a,other]){assert.equal((await matchingRead(f,e,user)).error.code,"P0002");assert.equal((await change(e,g,r,{user})).error.code,"P0002");assert.ok((await user.client.schema("private").from("matching_exclusions").select("*")).error);}
  for(const client of [f.auth.publicClient(),f.auth.admin]){assert.ok((await client.rpc("event_matching_configuration",{p_event_id:e.id})).error);assert.ok((await client.rpc("change_matching_exclusions",{p_event_id:e.id,p_expected_version:(await f.view(e)).version,p_giver_member_id:g,p_recipient_member_id:r,p_mutual:true,p_action:"add"})).error);}
  for(const status of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${status}' where id=${literal(owner.id)};`);try{assert.equal((await matchingRead(f,e)).error.code,"42501");assert.equal((await restriction(f,e,g,r,{version:1})).error.code,"42501");}finally{sql(`update public.profiles set account_status='active' where id=${literal(owner.id)};`);}}
 });
 await t.test("cross-event, self, missing endpoints and caller-selected owner arguments are rejected",async()=>{
  const {e}=await exclusionEvent(f),{e:another}=await exclusionEvent(f),[g,r]=await members(e),[foreign]=await members(another);
  for(const [giver,recipient] of [[g,g],[g,foreign],[randomUUID(),r]])assert.equal((await change(e,giver,recipient)).error.code,"22023");
  assert.ok((await f.call(owner,"change_matching_exclusions",{p_event_id:e.id,p_expected_version:(await f.view(e)).version,p_giver_member_id:g,p_recipient_member_id:r,p_mutual:false,p_action:"add",p_created_by:other.id})).error);
 });
 await t.test("cancelled and valid durable first-draw fixtures freeze restrictions without disclosing assignments",async()=>{
  const {e}=await exclusionEvent(f),ordered=(await members(e)).sort(),[g,,r]=ordered;for(const u of [a,b,c])await completeGifting(f,u,e);f.ok(await change(e,g,r));const drawId=randomUUID();sql(`begin;${assembly(e.id,drawId)}commit;`);
  const x=await read(e);assert.equal(x.editable,false);assert.ok(!JSON.stringify(x).includes(drawId));assert.equal((await change(e,g,r,{action:"remove"})).error.code,"P2001");const direct=await independentSql(`begin;delete from private.matching_exclusions where event_id=${literal(e.id)};commit;`);assert.equal(direct.code,"23514");
  const next=await exclusionEvent(f),[from,to]=await members(next.e);f.ok(await f.manage(next.e,"cancel"));assert.equal((await change(next.e,from,to)).error.code,"P2001");assert.equal((await read(next.e)).editable,false);
 });
 await t.test("a complete fixture candidate violating an exclusion cannot commit active draw history",async()=>{
  const {e}=await exclusionEvent(f);for(const user of [a,b,c])await completeGifting(f,user,e);const [g,r]=(await members(e)).sort();f.ok(await change(e,g,r));const before=await read(e);
  const attempted=await independentSql(`begin;${assembly(e.id)}commit;`);assert.equal(attempted.code,"23514");assert.equal(sql(`select count(*) from private.draw_runs where event_id=${literal(e.id)};`),"0");const after=await read(e);assert.equal(after.event_status,"registration_open");assert.equal(after.event_version,before.event_version);assert.equal(after.applicable_exclusion_count,1);
 });
 for(const mutual of [false,true])await t.test(`concurrent ${mutual?"mutual":"directional"} duplicates serialize without duplicates`,async()=>{
  const {e}=await exclusionEvent(f),[g,r]=await members(e),version=(await f.view(e)).version,results=await concurrentOnEvent(e.id,[()=>restriction(f,e,g,r,{mutual,version}),()=>restriction(f,e,mutual?r:g,mutual?g:r,{mutual,version})]);assert.equal(results.filter(x=>!x.error).length,1);assert.equal(results.find(x=>x.error).error.code,"40001");assert.equal((await read(e)).applicable_exclusion_count,mutual?2:1);
 });
 await t.test("concurrent creation versus removal preserves whole mutual changes",async()=>{
  const {e}=await exclusionEvent(f),[g,r]=await members(e);f.ok(await change(e,g,r));const version=(await f.view(e)).version,results=await concurrentOnEvent(e.id,[()=>restriction(f,e,g,r,{mutual:true,version}),()=>restriction(f,e,g,r,{action:"remove",version})]);assert.equal(results.filter(r=>!r.error).length,1);assert.ok([0,2].includes((await read(e)).applicable_exclusion_count));
 });
 for(const action of ["withdrawal","removal","organiser participation","cancellation"])await t.test(`exclusion change versus ${action} has a valid serial result`,async()=>{
  const {e}=await exclusionEvent(f,{participating:action==="organiser participation"}),x=await read(e),ma=(await f.workspace(a,e)).membership,mb=(await f.workspace(b,e)).membership,g=action==="organiser participation"?x.members.find(m=>m.is_organiser).member_id:ma.id;
  const mutation=action==="withdrawal"?()=>f.withdraw(a,e,ma,x.event_version):action==="removal"?()=>f.remove(e,ma,x.event_version):action==="cancellation"?()=>f.manage(e,"cancel",x.event_version):()=>f.call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:x.event_version,p_patch:{organiser_participates:false}});
  const results=await concurrentOnEvent(e.id,[()=>restriction(f,e,g,mb.id,{version:x.event_version}),mutation]);assert.equal(results.filter(r=>!r.error).length,1);assert.equal(results.find(r=>r.error).error.code,"40001");f.invariant(e);
 });
 await t.test("exclusion creation versus rejoining cannot target an inactive member before resumption",async()=>{
  const {e}=await exclusionEvent(f),ma=(await f.workspace(a,e)).membership,mb=(await f.workspace(b,e)).membership;f.ok(await f.remove(e,ma));const removed=(await f.workspace(a,e)).membership,grant=f.ok(await f.authorise(e,removed)),version=(await f.view(e)).version;
  const results=await concurrentOnEvent(e.id,[()=>restriction(f,e,ma.id,mb.id,{version}),()=>f.accept(a,e,removed,grant,version)]);assert.ok(results[0].error);assert.ok(["40001","22023"].includes(results[0].error.code));assert.ok(!results[1].error);assert.equal((await read(e)).registered_count,3);f.ok(await change(e,ma.id,mb.id));
 });
 for(const kind of ["restriction","membership"])await t.test(`STABLE matching snapshot remains coherent while ${kind} change waits in another backend`,async()=>{
  const {e}=await exclusionEvent(f),before=await read(e),ma=(await f.workspace(a,e)).membership,mb=(await f.workspace(b,e)).membership;
  await heldReadinessChange(e.id,{mutation:kind==="restriction"?()=>restriction(f,e,ma.id,mb.id,{version:before.event_version}):()=>f.withdraw(a,e,ma,before.event_version)},async()=>{const x=await read(e);assert.equal(x.input_context,before.input_context);assert.equal(x.event_version,before.event_version);assert.equal(x.registered_count,3);assert.equal(x.applicable_exclusion_count,0);});
  const after=await read(e);assert.notEqual(after.input_context,before.input_context);assert.equal(after.event_version,before.event_version+1);assert.equal(after.registered_count,kind==="membership"?2:3);assert.equal(after.applicable_exclusion_count,kind==="restriction"?1:0);
 });
 }finally{await cleanupExclusions(f);}
});
