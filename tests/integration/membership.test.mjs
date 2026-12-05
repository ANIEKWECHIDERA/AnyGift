import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {registrationSql as sql,literal,concurrentOnEvent} from "../support/registration-concurrency.mjs";
test("membership management through genuine JWTs and persisted serialised outcomes",async t=>{
 const f=await membershipFixture(),[owner,a,b,c,other,inactive]=f.users;
 const {ok,view,workspace,make,invite,join,requests,review,remove,withdraw,authorise,accept,manage,invariant,call}=f;
 async function removed(config={}){const e=await make(config),link=await invite(e);ok(await join(a,e,link));const m=(await workspace(a,e)).membership;ok(await remove(e,m));return {e,link,m:(await workspace(a,e)).membership};}
 try{
 await t.test("removal releases exactly one place, preserves records, protects reasons and retries safely",async()=>{
  const e=await make(),link=await invite(e);ok(await join(a,e,link));const m=(await workspace(a,e)).membership,v=(await view(e)).version;
  for(const reason of [" ","x".repeat(1001),"invalid\u0001"])assert.equal((await remove(e,m,v,reason)).error?.code,"22023");
  ok(await remove(e,m,v));ok(await remove(e,m,v));assert.equal(invariant(e).occupied,0);assert.equal(invariant(e).members,2);assert.equal((await view(e)).version,v+1);
  const own=await workspace(a,e);assert.equal(own.membership.membership_status,"removed");assert.ok(!JSON.stringify(own).includes("Confidential fictional removal"));assert.equal((await call(a,"event_workspace",{p_event_id:e.id})).data.length,0);
  const admin=ok(await call(owner,"membership_management",{p_event_id:e.id}));assert.equal(admin.find(x=>x.id===m.id).removal_reason,"Confidential fictional removal");
  ok(await join(a,e,link));assert.equal((await workspace(a,e)).membership.membership_status,"removed");assert.equal(sql(`select count(*) from public.invitations where event_id=${literal(e.id)};`),"1");
 });
 await t.test("pending is not removable; controlling owner cannot be removed or withdrawn",async()=>{
  const e=await make({registration_mode:"approval_required",organiser_participates:true}),g=await invite(e);ok(await join(a,e,g));assert.equal((await remove(e,(await workspace(a,e)).membership)).error?.code,"P1005");
  const own=(await workspace(owner,e)).membership;assert.equal((await remove(e,own)).error?.code,"P1005");assert.equal((await withdraw(owner,e,own)).error?.code,"P1005");invariant(e);
 });
 await t.test("rejoining is two-stage, account-bound, idempotent and never reserves capacity",async()=>{
  const {e,m}=await removed(),v=(await view(e)).version,key=randomUUID();const g=ok(await authorise(e,m,key,v));assert.equal(invariant(e).occupied,0);assert.equal((await view(e)).version,v);
  assert.deepEqual(ok(await authorise(e,m,key,v)),g);assert.equal((await authorise(e,m,key,v+1)).error,null,"creation receipt survives unrelated event version");
  assert.equal((await authorise(e,m)).error?.code,"55000");assert.equal((await accept(b,e,m,g)).error?.code,"P0002");
  assert.equal(ok(await call(owner,"event_invitations",{p_event_id:e.id})).length,1,"account-bound opportunity never enters shareable links");
  assert.equal((await workspace(a,e)).rejoining.id,g.id);const accepted=ok(await accept(a,e,m,g,v));assert.equal(accepted.membership.id,m.id);assert.equal(accepted.membership.round,2);assert.equal(accepted.membership.approval_status,"not_required");
  ok(await accept(a,e,m,g,v));assert.equal(invariant(e).occupied,1);assert.equal((await view(e)).version,v+1);assert.equal(accepted.history[0].membership_status,"removed");assert.ok(!JSON.stringify(accepted).includes("Confidential fictional removal"));
  assert.equal(sql(`select registration_history->0->>'removal_reason' from public.event_members where id=${literal(m.id)};`),"Confidential fictional removal");
  const current=(await workspace(a,e)).membership;ok(await remove(e,current));const after=(await view(e)).version;ok(await accept(a,e,m,g,v));assert.equal((await workspace(a,e)).membership.membership_status,"removed");assert.equal((await view(e)).version,after,"old consumed grant retry cannot reactivate a later terminal state");
 });
 await t.test("bound opportunities reject every ordinary token path even with controlled secret knowledge",async()=>{
  const {e,m}=await removed(),grant=ok(await authorise(e,m)),token=randomBytes(32).toString("base64url"),hash=createHash("sha256").update(token).digest("hex");
  // Controlled fixture only: production discards the bound opportunity secret.
  sql(`update public.invitations set token_hash=decode('${hash}','hex') where id=${literal(grant.id)};`);
  assert.equal((await call(a,"preview_invitation",{p_token_hash:hash})).data.state,"unavailable");assert.equal((await call(a,"invitation_registration_context",{p_token:token})).data.state,"unavailable");
  assert.equal((await call(a,"accept_event_invitation",{p_token:token,p_display_name:"Fictional",p_expected_version:(await view(e)).version})).error?.code,"P1005");assert.equal((await call(a,"decline_event_invitation",{p_token:token})).error?.code,"P1005");
  assert.equal((await call(owner,"issue_event_invitation",{p_event_id:e.id,p_expected_version:(await view(e)).version,p_request_id:randomUUID(),p_config:{expiry_days:7},p_replaces_id:grant.id,p_invitation_version:grant.version})).error?.code,"P1005");assert.equal(invariant(e).occupied,0);
 });
 await t.test("rejected and withdrawn requests retain immutable previous-round decisions and notes",async()=>{
  for(const state of ["rejected","withdrawn"]){const e=await make({registration_mode:"approval_required"}),g=await invite(e);ok(await join(a,e,g));let m=(await workspace(a,e)).membership;
   const r=(await requests(e))[0];if(state==="rejected")ok(await review(e,r,"rejected"));else ok(await withdraw(a,e,m));m=(await workspace(a,e)).membership;
   const grant=ok(await authorise(e,m));ok(await accept(a,e,m,grant));const current=await workspace(a,e),historical=(await requests(e))[0];assert.equal(historical.status,state);assert.equal(historical.is_current,false);assert.equal(historical.registration_round,1);assert.equal(current.membership.round,2);assert.equal(current.membership.approval_status,"not_required");
   if(state==="rejected")assert.equal(historical.internal_note,"Confidential fictional decision");assert.ok(!JSON.stringify(current).includes("Confidential fictional decision"));invariant(e);
  }
 });
 await t.test("full acceptance leaves authorisation unconsumed and a freed place allows recovery",async()=>{
  const {e,m,link}=await removed({organiser_participates:true}),g=ok(await authorise(e,m));ok(await join(b,e,link));ok(await join(c,e,link));assert.equal((await accept(a,e,m,g)).error?.code,"P1006");assert.equal(sql(`select status from public.invitations where id=${literal(g.id)};`),"active");
  ok(await withdraw(b,e,(await workspace(b,e)).membership));ok(await accept(a,e,m,g));assert.equal(invariant(e).occupied,3);
 });
 await t.test("expiry, revocation, stale versions and wrong-stage requests leave terminal history unchanged",async()=>{
  const {e,m}=await removed();let g=ok(await authorise(e,m));assert.equal((await accept(a,e,m,g,1)).error?.code,"40001");ok(await call(owner,"revoke_event_invitation",{p_invitation_id:g.id,p_expected_version:g.version}));assert.equal((await accept(a,e,m,g)).error?.code,"P1002");
  g=ok(await authorise(e,m));sql(`update public.invitations set created_at=clock_timestamp()-interval '8 days',expires_at=clock_timestamp()-interval '1 second' where id=${literal(g.id)};`);assert.equal((await accept(a,e,m,g)).error?.code,"P1002");assert.equal((await workspace(a,e)).membership.membership_status,"removed");assert.equal(invariant(e).occupied,0);
 });
 await t.test("anonymous, cross-account, inactive and crafted raw REST operations preserve boundaries",async()=>{
  const {e,m}=await removed(),g=ok(await authorise(e,m));for(const user of [a,other]){assert.equal((await call(user,"membership_management",{p_event_id:e.id})).error?.code,"P0002");assert.equal((await call(user,"remove_event_participant",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:(await view(e)).version,p_reason:"forged"})).error?.code,"P0002");assert.equal((await call(user,"authorise_member_rejoining",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:4,p_request_id:randomUUID()})).error?.code,"P0002");}
  for(const client of [f.auth.publicClient(),f.auth.admin])for(const [name,args] of [["membership_management",{p_event_id:e.id}],["remove_event_participant",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:4,p_reason:"forged"}],["authorise_member_rejoining",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:4,p_request_id:randomUUID()}],["accept_member_rejoining",{p_invitation_id:g.id,p_expected_version:m.version,p_expected_event_version:4,p_display_name:"Fictional"}]])assert.equal((await client.rpc(name,args)).error?.code,"42501");
  for(const user of [owner,a,other])for(const payload of [{is_organiser:true},{membership_status:"accepted"},{registration_history:[]},{user_id:other.id}])assert.equal((await user.client.from("event_members").update(payload).eq("id",m.id)).error?.code,"42501");
  for(const state of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${state}' where id in (${literal(a.id)},${literal(owner.id)});`);assert.equal((await accept(a,e,m,g,4)).error?.code,"42501");assert.equal((await remove(e,m,4)).error?.code,"42501");assert.equal((await authorise(e,m,randomUUID(),4)).error?.code,"42501");sql(`update public.profiles set account_status='active' where id in (${literal(a.id)},${literal(owner.id)});`);}
  sql(`update auth.users set email_confirmed_at=null where id=${literal(a.id)};`);assert.equal((await accept(a,e,m,g)).error?.code,"P1001");sql(`update auth.users set email_confirmed_at=clock_timestamp() where id=${literal(a.id)};`);invariant(e);assert.ok(inactive);
 });
 await t.test("all non-pre-draw fixtures prohibit new removal and rejoining without implementing a draw",async()=>{
  for(const status of ["draw_completed","exchange_in_progress","completed","archived"]){const {e,m}=await removed(),g=ok(await authorise(e,m));sql(`update public.events set status='${status}',archived_at=case when '${status}'='archived' then clock_timestamp() else null end where id=${literal(e.id)};`);assert.equal((await authorise(e,m)).error?.code,"P1007");assert.equal((await accept(a,e,m,g)).error?.code,"P1007");
   sql(`update public.events set status='registration_open',archived_at=null where id=${literal(e.id)};`);ok(await accept(a,e,m,g));sql(`update public.events set status='${status}',archived_at=case when '${status}'='archived' then clock_timestamp() else null end where id=${literal(e.id)};`);assert.equal((await remove(e,(await workspace(a,e)).membership)).error?.code,"P1005");invariant(e);
  }
 });
 await t.test("registration closure blocks rejoining but permits removal; reopen restores valid acceptance",async()=>{
  const {e,m}=await removed(),g=ok(await authorise(e,m));ok(await manage(e,"close"));assert.equal((await accept(a,e,m,g)).error?.code,"P1007");assert.equal((await authorise(e,m)).error?.code,"P1007");ok(await manage(e,"reopen"));ok(await accept(a,e,m,g));ok(await manage(e,"close"));ok(await remove(e,(await workspace(a,e)).membership));assert.equal(invariant(e).occupied,0);
 });
 await t.test("cancelled event denies every new lifecycle/registration transition while retaining safe history",async()=>{
  const e=await make({registration_mode:"approval_required"}),link=await invite(e),selected=await invite(e,b);ok(await join(a,e,link));const r=(await requests(e))[0];ok(await review(e,r,"rejected"));const m=(await workspace(a,e)).membership,g=ok(await authorise(e,m));ok(await manage(e,"cancel"));const v=(await view(e)).version;
  for(const [name,args] of [["issue_event_invitation",{p_event_id:e.id,p_expected_version:v,p_request_id:randomUUID(),p_config:{invitation_type:"individual",invitee_email:c.email}}],["update_published_event",{p_event_id:e.id,p_expected_version:v,p_patch:{name:"No change"}}],["publish_draft_event",{p_event_id:e.id,p_expected_version:v}],["manage_event_registration",{p_event_id:e.id,p_expected_version:v,p_action:"reopen"}]])assert.ok((await call(owner,name,args)).error);
  assert.equal((await join(c,e,link)).error?.code,"P1007");assert.equal((await join(b,e,selected)).error?.code,"P1007");assert.equal((await accept(a,e,m,g)).error?.code,"P1007");assert.equal((await authorise(e,m)).error?.code,"P1007");assert.equal((await workspace(a,e)).event.status,"cancelled");assert.equal(invariant(e).members,2);
 });
 await t.test("rejoining versus direct registration competes for one place on separate connections",async()=>{
  const {e,m,link}=await removed({organiser_participates:true}),g=ok(await authorise(e,m));ok(await join(b,e,link));const v=(await view(e)).version;
  const r=await concurrentOnEvent(e.id,[()=>accept(a,e,m,g,v),()=>join(c,e,link,v)]);assert.equal(r.filter(x=>!x.error).length,1);assert.equal(r.find(x=>x.error).error.code,"P1006");assert.equal(invariant(e).occupied,3);if(r[0].error)assert.equal(sql(`select status from public.invitations where id=${literal(g.id)};`),"active");
 });
 await t.test("removal versus withdrawal releases one place exactly once",async()=>{
  const e=await make(),link=await invite(e);ok(await join(a,e,link));const m=(await workspace(a,e)).membership,v=(await view(e)).version,r=await concurrentOnEvent(e.id,[()=>remove(e,m,v),()=>withdraw(a,e,m,v)]);assert.equal(r.filter(x=>!x.error).length,1);assert.equal(r.find(x=>x.error).error.code,"40001");assert.equal(invariant(e).occupied,0);assert.equal((await view(e)).version,v+1);
 });
 await t.test("removal versus registration, and withdrawal versus approval, have valid serial outcomes",async()=>{
  const e=await make({organiser_participates:true}),link=await invite(e);ok(await join(a,e,link));ok(await join(b,e,link));let v=(await view(e)).version;const m=(await workspace(a,e)).membership;
  const r=await concurrentOnEvent(e.id,[()=>remove(e,m,v),()=>join(c,e,link,v)]);assert.ok(!r[0].error);assert.ok(["P1006","40001"].includes(r[1].error?.code));assert.equal(invariant(e).occupied,2);ok(await join(c,e,link));assert.equal(invariant(e).occupied,3);
  const p=await make({registration_mode:"approval_required"}),g=await invite(p);ok(await join(a,p,g));ok(await join(b,p,g));const rows=await requests(p);v=(await view(p)).version;const pm=(await workspace(a,p)).membership;
  const both=await concurrentOnEvent(p.id,[()=>withdraw(a,p,pm,v),()=>review(p,rows.find(x=>x.member_id!==pm.id),"approved",v)]);assert.equal(both.filter(x=>!x.error).length,1);assert.equal(both.find(x=>x.error).error.code,"40001");invariant(p);
 });
 await t.test("approval versus rejection and applicant withdrawal cannot contradict request parity",async()=>{
  for(const against of ["rejection","withdrawal"]){const e=await make({registration_mode:"approval_required"}),g=await invite(e);ok(await join(a,e,g));const r=(await requests(e))[0],m=(await workspace(a,e)).membership,v=(await view(e)).version;
   const both=await concurrentOnEvent(e.id,[()=>review(e,r,"approved",v),()=>against==="rejection"?review(e,r,"rejected",v):withdraw(a,e,m,v)]);assert.equal(both.filter(x=>!x.error).length,1);assert.equal(both.find(x=>x.error).error.code,"40001");invariant(e);
  }
 });
 await t.test("rejoining versus revocation, cancellation and duplicate acceptance preserve one authoritative record",async()=>{
  for(const against of ["revoke","cancel","duplicate"]){const {e,m}=await removed(),g=ok(await authorise(e,m)),v=(await view(e)).version;
   const r=await concurrentOnEvent(e.id,[()=>accept(a,e,m,g,v),()=>against==="revoke"?call(owner,"revoke_event_invitation",{p_invitation_id:g.id,p_expected_version:g.version}):against==="cancel"?manage(e,"cancel",v):accept(a,e,m,g,v)]);
   assert.equal(r.filter(x=>!x.error).length,against==="duplicate"?2:1);const state=invariant(e);assert.equal(state.members,2);assert.equal(state.occupied,(await workspace(a,e)).membership.membership_status==="accepted"?1:0);if(against==="duplicate")assert.equal((await view(e)).version,v+1);
  }
 });
 await t.test("individual claim versus regeneration invalidates exactly one old-token path",async()=>{
  const e=await make(),link=await invite(e,a),v=(await view(e)).version;
  const r=await concurrentOnEvent(e.id,[()=>join(a,e,link,v),()=>call(owner,"issue_event_invitation",{p_event_id:e.id,p_expected_version:v,p_request_id:randomUUID(),p_config:{expiry_days:7},p_replaces_id:link.invitation.id,p_invitation_version:link.invitation.version})]);
  assert.equal(r.filter(x=>!x.error).length,1);assert.ok(["40001","P1002"].includes(r.find(x=>x.error).error.code));invariant(e);assert.ok(["claimed","revoked"].includes(sql(`select status from public.invitations where id=${literal(link.invitation.id)};`)));
 });
 await t.test("queued direct and rejoining acceptances recheck the database deadline after acquiring the lock",async()=>{
  const {e,m,link}=await removed(),grant=ok(await authorise(e,m)),v=(await view(e)).version;
  const r=await concurrentOnEvent(e.id,[()=>join(b,e,link,v),()=>accept(a,e,m,grant,v)],{releaseSql:`update public.events set registration_deadline=clock_timestamp() where id=${literal(e.id)};`});
  assert.ok(r.every(x=>x.error?.code==="P1007"));assert.equal(invariant(e).occupied,0);assert.equal(sql(`select status from public.invitations where id=${literal(grant.id)};`),"active");
  const extended=ok(await call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:v,p_patch:{registration_deadline:"2030-01-01T00:00:00Z"}}));assert.ok(extended);ok(await accept(a,e,m,grant));invariant(e);
 });
 await t.test("deadline equality is closed, absent deadline is open, invitation expiry is independent",async()=>{
  const e=await make(),g=await invite(e);assert.equal(sql(`select private.registration_availability(e,0,'2030-01-01T00:00:00Z') from public.events e where id=${literal(e.id)};`),"available");
  sql(`update public.events set registration_deadline='2030-01-01T00:00:00Z' where id=${literal(e.id)};`);
  for(const [instant,state] of [["2029-12-31T23:59:59.999999Z","available"],["2030-01-01T00:00:00Z","deadline_passed"],["2030-01-01T00:00:00.000001Z","deadline_passed"]])assert.equal(sql(`select private.registration_availability(e,0,'${instant}') from public.events e where id=${literal(e.id)};`),state);
  sql(`update public.events set registration_deadline=clock_timestamp()-interval '1 second' where id=${literal(e.id)};`);assert.equal((await join(a,e,g)).error?.code,"P1007");let v=(await view(e)).version;ok(await call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:v,p_patch:{registration_deadline:null}}));
  sql(`update public.invitations set created_at=clock_timestamp()-interval '31 days',expires_at=clock_timestamp()-interval '1 second' where id=${literal(g.invitation.id)};`);assert.equal((await join(a,e,g)).error?.code,"P1002");invariant(e);
 });
 }finally{await f.cleanup();}
});
