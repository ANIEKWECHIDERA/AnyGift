import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
import {heldReadinessChange} from "../support/readiness-snapshot.mjs";
export function coherent(r){
 assert.equal(r.participants.length,r.registered_count);assert.equal(r.occupied_places,r.registered_count);
 assert.equal(r.eligible_count,r.participants.filter(m=>m.preliminarily_eligible).length);
 assert.equal(r.eligible_account_count,r.participants.filter(m=>m.account_eligible).length);
 assert.equal(r.account_issue_count,r.registered_count-r.eligible_account_count);
 assert.equal(Object.values(r.gifting_counts).reduce((a,b)=>a+b,0),r.registered_count);
 for(const [state,n] of Object.entries(r.gifting_counts))assert.equal(r.participants.filter(m=>m.gifting_state===state).length,n);
 for(const m of r.participants){assert.equal(m.preliminarily_eligible,m.account_eligible&&m.name_valid&&m.gifting_state==="complete");assert.equal(m.state,m.account_eligible?m.gifting_state:"account_issue");}
 assert.equal(r.preliminary_ready,r.blockers.length===0);assert.equal(r.matching_feasibility,"not_evaluated");
 if(r.preliminary_ready){assert.equal(r.readiness_available,true);assert.ok(r.registered_count>=3&&r.registered_count<=r.participant_limit);assert.equal(r.eligible_count,r.registered_count);assert.equal(r.pending_request_count,0);}
 return r;
}
test("preliminary readiness uses real JWTs, private projections and coherent snapshots",async t=>{
 const f=await membershipFixture(6),[owner,a,b,c,d,other]=f.users,{ok,call}=f;
 const read=async(e,user=owner)=>coherent(ok(await call(user,"event_draw_readiness",{p_event_id:e.id})));
 const own=async(user,e)=>ok(await call(user,"my_gift_profile",{p_event_id:e.id}));
 async function save(user,e,config={gift_preference_mode:"surprise"},complete=true){const r=await own(user,e);return ok(await call(user,"save_my_gift_profile",{p_event_id:e.id,p_expected_version:r.profile?.version??0,p_expected_event_version:r.event_version,p_request_id:randomUUID(),p_config:config,p_complete:complete,p_discard_wishlist:false}));}
 const patch=async(e,p)=>ok(await call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:(await f.view(e)).version,p_patch:p}));
 async function setup(users=[a,b,c],complete=true,config={}){const e=await f.make({participant_limit:5,...config}),link=await f.invite(e);for(const user of users){ok(await f.join(user,e,link));if(complete)await save(user,e);}if(config.organiser_participates&&complete)await save(owner,e);return {e,link};}
 try{
 await t.test("zero, one, two and three registered members; reads never create profiles or change versions",async()=>{
  const e=await f.make({participant_limit:50}),link=await f.invite(e);let r=await read(e);assert.equal(r.registered_count,0);assert.equal(r.eligible_count,0);assert.ok(r.blockers.includes("MINIMUM_PARTICIPANTS"));const version=r.event_version;assert.equal((await read(e)).event_version,version);
  for(const [i,user] of [a,b,c].entries()){ok(await f.join(user,e,link));await save(user,e);r=await read(e);assert.equal(r.registered_count,i+1);assert.equal(r.eligible_count,i+1);assert.equal(r.preliminary_ready,i===2);}
  assert.equal(r.participant_limit,50);assert.equal(r.event_status,"registration_open");assert.equal(r.registration_availability,"available");assert.equal(sql(`select count(*) from public.gift_profiles where event_id=${literal(e.id)};`),"3");
 });
 await t.test("profile states, explicit Surprise me, invalidation and ordinary confirmed edits reconcile",async()=>{
  const {e}=await setup([a,b,c],false);await save(b,e,{gift_preference_mode:"wishlist",wishlist_items:[]},false);await save(c,e);let r=await read(e);assert.deepEqual(r.gifting_counts,{not_started:1,incomplete:1,complete:1,confirmation_required:0});
  const item={item_name:"PRIVATE_IDEA_CANARY",description:"PRIVATE_DESCRIPTION_CANARY",product_url:"https://example.test/private-readiness",display_order:1};await save(a,e,{gift_preference_mode:"wishlist",wishlist_items:[item],hobbies:"PRIVATE_HOBBY_CANARY",personal_note:"PRIVATE_NOTE_CANARY"});await save(b,e);r=await read(e);assert.equal(r.preliminary_ready,true);
  const before=await own(c,e),after=await save(c,e,{gift_preference_mode:"surprise",personal_note:"PRIVATE_EDIT_CANARY"},false);assert.equal(before.profile.completed_at,after.profile.completed_at);assert.equal((await read(e)).preliminary_ready,true);
  await save(a,e,{gift_preference_mode:"wishlist",wishlist_items:[]},false);r=await read(e);assert.equal(r.gifting_counts.incomplete,1);assert.equal(r.preliminary_ready,false);
  const json=JSON.stringify(r);for(const secret of ["PRIVATE_","example.test/private-readiness","wishlist","surprise",...f.users.map(u=>u.id)])assert.ok(!json.includes(secret));
  for(const row of r.participants)assert.deepEqual(Object.keys(row).sort(),["member_id","display_name","is_organiser","name_valid","gifting_state","account_eligible","state","preliminarily_eligible"].sort());
 });
 await t.test("inactive, unverified, banned, deleted and anonymous accounts stay in the roster with generic blockers",async()=>{
  const {e}=await setup();const version=(await read(e)).event_version;
  for(const status of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${status}' where id=${literal(a.id)};`);const r=await read(e);assert.equal(r.registered_count,3);assert.equal(r.occupied_places,3);assert.equal(r.account_issue_count,1);assert.equal(r.eligible_count,2);assert.equal(r.gifting_counts.complete,3);assert.equal(r.event_version,version);assert.ok(!JSON.stringify(r).includes(status));assert.equal(ok(await call(owner,"event_gifting_completion",{p_event_id:e.id})).participants.length,2);}
  sql(`update public.profiles set account_status='active' where id=${literal(a.id)};update auth.users set email_confirmed_at=null,raw_user_meta_data='{"email_verified":true,"account_status":"active"}' where id=${literal(a.id)};update public.contact_preferences set notification_email='fictional-readiness-notification@example.test',email_verified_at=clock_timestamp() where user_id=${literal(a.id)};`);
  assert.equal((await read(e)).account_issue_count,1);sql(`update auth.users set email_confirmed_at=clock_timestamp() where id=${literal(a.id)};`);
  for(const [change,restore] of [["banned_until=clock_timestamp()+interval '1 hour'","banned_until=null"],["deleted_at=clock_timestamp()","deleted_at=null"],["is_anonymous=true","is_anonymous=false"]]){sql(`update auth.users set ${change} where id=${literal(a.id)};`);assert.equal((await read(e)).eligible_count,2);sql(`update auth.users set ${restore} where id=${literal(a.id)};`);}
  assert.equal((await read(e)).preliminary_ready,true);
 });
 await t.test("participating owner inclusion and resumption require current-period confirmation",async()=>{
  const {e}=await setup();await patch(e,{organiser_participates:true});let r=await read(e);assert.equal(r.registered_count,4);assert.equal(r.gifting_counts.not_started,1);await save(owner,e);const self=await f.workspace(owner,e);ok(await call(owner,"save_my_event_name",{p_event_id:e.id,p_expected_version:self.membership.version,p_expected_event_version:self.event_version,p_display_name:"Fictional organiser"}));assert.equal((await read(e)).preliminary_ready,true);
  await patch(e,{organiser_participates:false});assert.equal((await read(e)).registered_count,3);await patch(e,{organiser_participates:true});r=await read(e);assert.equal(r.gifting_counts.confirmation_required,1);assert.equal(r.preliminary_ready,false);assert.equal(r.participants.filter(m=>m.is_organiser).length,1);await save(owner,e);assert.equal((await read(e)).preliminary_ready,true);
 });
 await t.test("withdrawal, removal and account-bound rejoining never silently exclude an accepted blocker",async()=>{
  const {e,link}=await setup();const retained=(await own(a,e)).profile.id;ok(await f.remove(e,(await f.workspace(a,e)).membership));ok(await f.withdraw(b,e,(await f.workspace(b,e)).membership));assert.equal((await read(e)).registered_count,1);
  const removed=(await f.workspace(a,e)).membership,grant=ok(await f.authorise(e,removed));assert.equal((await read(e)).registered_count,1);ok(await f.accept(a,e,removed,grant));let r=await read(e);assert.equal(r.registered_count,2);assert.equal(r.gifting_counts.confirmation_required,1);assert.equal((await own(a,e)).profile.id,retained);await save(a,e);ok(await f.join(d,e,link));await save(d,e);r=await read(e);assert.equal(r.registered_count,3);assert.equal(r.preliminary_ready,true);
 });
 await t.test("pending applications are separate blockers; closed/deadline-passed review and gifting remain valid",async()=>{
  const {e,link}=await setup();await patch(e,{registration_mode:"approval_required"});ok(await f.join(d,e,link));ok(await f.join(other,e,link));let r=await read(e);assert.equal(r.registered_count,3);assert.equal(r.pending_request_count,2);assert.equal(r.eligible_count,3);assert.equal(r.preliminary_ready,false);assert.ok(r.blockers.includes("PENDING_APPLICATIONS"));
  ok(await f.manage(e,"close"));sql(`update public.events set registration_deadline=clock_timestamp()-interval '1 second' where id=${literal(e.id)};`);const requests=await f.requests(e);ok(await f.review(e,requests[0],"rejected"));ok(await f.review(e,requests[1],"approved"));r=await read(e);assert.equal(r.pending_request_count,0);assert.equal(r.registered_count,4);assert.equal(r.gifting_counts.not_started,1);
  const joined=(await f.workspace(d,e)).membership.approval_status==="approved"?d:other;await save(joined,e);r=await read(e);assert.equal(r.preliminary_ready,true);assert.equal(r.event_status,"registration_closed");assert.equal(r.registration_availability,"not_open");
 });
 await t.test("cancellation and controlled post-draw fixtures remain unavailable without assignments",async()=>{
  const {e}=await setup();assert.equal((await read(e)).preliminary_ready,true);ok(await f.manage(e,"cancel"));let r=await read(e);assert.equal(r.registered_count,3);assert.equal(r.preliminary_ready,false);assert.equal(r.readiness_available,false);
  const next=await setup();for(const status of ["draw_completed","exchange_in_progress","completed","archived"]){sql(`update public.events set status='${status}',archived_at=${status==="archived"?"clock_timestamp()":"null"} where id=${literal(next.e.id)};`);r=await read(next.e);assert.equal(r.readiness_available,false);assert.equal(r.preliminary_ready,false);}
  assert.equal(sql("select count(*) from information_schema.tables where table_schema='public' and table_name in ('assignments','draw_members','draw_runs','matching_exclusions');"),"0");
 });
 await t.test("real JWT and raw REST boundaries remain owner-only and non-disclosing",async()=>{
  const {e}=await setup();for(const user of [a,b,other])assert.equal((await call(user,"event_draw_readiness",{p_event_id:e.id})).error?.code,"P0002");assert.equal((await call(other,"event_draw_readiness",{p_event_id:randomUUID()})).error?.code,"P0002");
  assert.ok((await f.auth.publicClient().rpc("event_draw_readiness",{p_event_id:e.id})).error);assert.ok((await f.auth.admin.rpc("event_draw_readiness",{p_event_id:e.id})).error);
  for(const user of [owner,a])for(const table of ["gift_profiles","wishlist_items"])assert.ok((await user.client.from(table).select("*")).error);
  for(const status of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${status}' where id=${literal(owner.id)};`);try{assert.equal((await call(owner,"event_draw_readiness",{p_event_id:e.id})).error?.code,"42501");}finally{sql(`update public.profiles set account_status='active' where id=${literal(owner.id)};`);}}
 });
 const races=[
  ["profile completion",async()=>{const x=await setup([a,b,c],false);await save(b,x.e);await save(c,x.e);return {...x,mutation:()=>save(a,x.e),after:r=>assert.equal(r.eligible_count,3)};}],
  ["withdrawal",async()=>{const x=await setup(),m=(await f.workspace(a,x.e)).membership;return {...x,mutation:()=>f.withdraw(a,x.e,m),after:r=>assert.equal(r.registered_count,2)};}],
  ["removal",async()=>{const x=await setup(),m=(await f.workspace(a,x.e)).membership;return {...x,mutation:()=>f.remove(x.e,m),after:r=>assert.equal(r.registered_count,2)};}],
  ["rejoining",async()=>{const x=await setup();ok(await f.remove(x.e,(await f.workspace(a,x.e)).membership));const m=(await f.workspace(a,x.e)).membership,g=ok(await f.authorise(x.e,m));return {...x,mutation:()=>f.accept(a,x.e,m,g),after:r=>{assert.equal(r.registered_count,3);assert.equal(r.gifting_counts.confirmation_required,1);}};}],
  ["organiser participation",async()=>{const x=await setup([a,b],true,{organiser_participates:true});return {...x,mutation:()=>patch(x.e,{organiser_participates:false}),after:r=>assert.equal(r.registered_count,2)};}],
  ["approval",async()=>{const x=await setup();await patch(x.e,{registration_mode:"approval_required"});ok(await f.join(d,x.e,x.link));const request=(await f.requests(x.e))[0];return {...x,mutation:()=>f.review(x.e,request),after:r=>{assert.equal(r.registered_count,4);assert.equal(r.pending_request_count,0);}};}],
  ["cancellation",async()=>{const x=await setup();return {...x,mutation:()=>f.manage(x.e,"cancel"),after:r=>assert.equal(r.readiness_available,false)};}],
 ];
 for(const [name,prepare] of races)await t.test(`consistent nonblocking snapshot while ${name} waits in an independent backend`,async()=>{
  const x=await prepare(),before=await read(x.e);await heldReadinessChange(x.e.id,{mutation:x.mutation},async()=>{const snapshots=await Promise.all([read(x.e),read(x.e),read(x.e)]);for(const r of snapshots){assert.equal(r.event_version,before.event_version);assert.equal(r.registered_count,before.registered_count);assert.equal(r.eligible_count,before.eligible_count);assert.equal(r.pending_request_count,before.pending_request_count);}});const after=await read(x.e);x.after(after);f.invariant(x.e);
 });
 await t.test("uncommitted account moderation cannot tear a snapshot; fresh read changes with the same event version",async()=>{
  const {e}=await setup(),before=await read(e);await heldReadinessChange(e.id,{change:`update public.profiles set account_status='suspended' where id=${literal(a.id)};`},async()=>{assert.equal((await read(e)).eligible_count,3);});const after=await read(e);assert.equal(after.event_version,before.event_version);assert.equal(after.registered_count,3);assert.equal(after.eligible_count,2);assert.equal(after.preliminary_ready,false);sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);
 });
 }finally{await f.cleanup();}
});
