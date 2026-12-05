import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {localAuth} from "../support/local-auth.mjs";
import {registrationSql as sql,literal,concurrentOnEvent} from "../support/registration-concurrency.mjs";
const digest=token=>createHash("sha256").update(token).digest("hex");
test("genuine JWT registration, approval, retention and separate-connection concurrency",async t=>{
 const fixture=localAuth(),users=[],owned=[];
 try{
  for(let n=0;n<8;n++){
   const email=fixture.email(),password=`${randomUUID()}-Aa1!`,created=await fixture.admin.auth.admin.createUser({email,password,email_confirm:true});assert.ok(!created.error&&created.data.user);
   const client=fixture.publicClient();assert.ok(!(await client.auth.signInWithPassword({email,password})).error);users.push({id:created.data.user.id,email,client});
  }
  const [owner,a,b,c,d,other,unverified,inactive]=users;
  const view=async e=>{const r=await owner.client.rpc("event_workspace",{p_event_id:e.id});assert.ok(!r.error);return r.data[0];};
  async function make(mode="open",config={}){
   const r=await owner.client.rpc("create_draft_event",{p_creation_key:randomUUID(),p_config:{name:"Fictional registration exchange",timezone:"UTC",exchange_type:"physical",description:"Public fictional description",location:"Confidential fixture venue",instructions:"Confidential fixture instructions",registration_mode:mode,participant_limit:3,...config}});assert.ok(!r.error);owned.push(r.data[0].event_id);
   const p=await owner.client.rpc("publish_draft_event",{p_event_id:r.data[0].event_id,p_expected_version:1});assert.ok(!p.error);return p.data;
  }
  async function invite(e,user=null,phone=false){const r=await owner.client.rpc("issue_event_invitation",{p_event_id:e.id,p_expected_version:(await view(e)).version,p_request_id:randomUUID(),p_config:user ? {invitation_type:"individual",...(phone ? {invitee_phone:"+12025550123"} : {invitee_email:user.email})} : {invitation_type:"general"}});assert.ok(!r.error);return {id:r.data.invitation.id,version:r.data.invitation.version,hash:digest(r.data.token),token:r.data.token,event:e};}
  const context=(user,link)=>user.client.rpc("invitation_registration_context",{p_token:link.token});
  const join=(user,link,version=link.event.version,name="Fictional \u674e participant")=>user.client.rpc("accept_event_invitation",{p_token:link.token,p_display_name:name,p_expected_version:version});
  const workspace=async(user,e)=>{const r=await user.client.rpc("participant_workspace",{p_event_id:e.id});assert.ok(!r.error);return r.data[0];};
  const requests=async e=>{const r=await owner.client.rpc("event_join_requests",{p_event_id:e.id});assert.ok(!r.error);return r.data;};
  const review=(r,e,decision="approved",note)=>owner.client.rpc("review_join_request",{p_request_id:r.id,p_expected_version:r.version,p_expected_event_version:e.version,p_decision:decision,...(note ? {p_note:note} : {})});
  const withdraw=(user,r)=>user.client.rpc("withdraw_event_membership",{p_member_id:r.membership.id,p_expected_version:r.membership.version,p_expected_event_version:r.event_version});
  const manage=(e,action)=>owner.client.rpc("manage_event_registration",{p_event_id:e.id,p_expected_version:e.version,p_action:action,...(action==="cancel" ? {p_reason:"Fictional cancellation"} : {})});
  await t.test("general open registration is reusable, idempotent and reserves exactly one place",async()=>{
   const e=await make(),link=await invite(e);let r=await join(a,link);assert.ok(!r.error);assert.equal(r.data.membership.approval_status,"not_required");assert.equal((await view(e)).occupied_places,1);assert.equal((await requests(e)).length,0);
   assert.ok(!(await join(a,link,1,"Another name")).error);assert.equal((await workspace(a,e)).membership.display_name,"Fictional \u674e participant");assert.equal((await view(e)).occupied_places,1);
   assert.ok(!(await join(b,link,(await view(e)).version)).error);assert.equal((await view(e)).occupied_places,2);assert.equal(sql(`select status from public.invitations where id=${literal(link.id)};`),"active");
   assert.equal(sql(`select count(*) from public.contact_preferences where user_id in (${literal(a.id)},${literal(b.id)}) and (notification_email is not null or whatsapp_number is not null or email_consent_at is not null);`),"0");
   assert.equal(sql(`select full_name is null from public.profiles where id=${literal(a.id)};`),"t","event name does not mutate account profile");
  });
  await t.test("approval requests reserve nothing; private notes stay private; terminal outcomes cannot auto-rejoin",async()=>{
   const e=await make("approval_required"),link=await invite(e);assert.ok(!(await join(a,link)).error);assert.equal((await view(e)).occupied_places,0);
   const pending=await workspace(a,e);assert.equal(pending.membership.approval_status,"pending");assert.ok(!(await join(a,link,1)).error);assert.equal((await requests(e)).length,1);
   for(const field of ["location","instructions","organiser_id","management_receipt"])assert.ok(!(field in pending.event));
   let r=(await requests(e))[0],updated=await view(e);const rejected=await review(r,updated,"rejected","Confidential organiser-only note");assert.ok(!rejected.error);
   const outcome=await workspace(a,e);assert.equal(outcome.membership.approval_status,"rejected");assert.ok(!JSON.stringify(outcome).includes("Confidential organiser-only note"));assert.equal((await requests(e))[0].internal_note,"Confidential organiser-only note");
   assert.ok(!(await join(a,link)).error);assert.equal((await workspace(a,e)).membership.approval_status,"rejected");assert.equal((await view(e)).occupied_places,0);
   const cards=await a.client.rpc("my_event_summaries");assert.ok(cards.data.some(card=>card.id===e.id&&card.participant_outcome==="Request rejected"));
   assert.equal((await a.client.rpc("event_workspace",{p_event_id:e.id})).data.length,0);assert.equal((await a.client.from("events").select("location").eq("id",e.id)).data.length,0);
  });
  await t.test("existing pending requests can be approved after closure/deadline and general revocation",async()=>{
   const e=await make("approval_required"),link=await invite(e);assert.ok(!(await join(a,link)).error);const r=(await requests(e))[0];
   let current=await view(e);assert.ok(!(await manage(current,"close")).error);sql(`update public.events set registration_deadline=clock_timestamp()-interval '1 second' where id=${literal(e.id)};`);
   assert.ok(!(await owner.client.rpc("revoke_event_invitation",{p_invitation_id:link.id,p_expected_version:1})).error);
   current=await view(e);const approved=await review(r,current);assert.ok(!approved.error);assert.equal((await workspace(a,e)).membership.approval_status,"approved");assert.equal((await view(e)).occupied_places,1);assert.equal((await view(e)).status,"registration_closed");
   assert.ok(!(await review(r,current)).error);assert.equal((await view(e)).occupied_places,1);assert.equal((await review(r,current,"rejected")).error?.code,"40001");
  });
  await t.test("verified current email claims bypass general approval, but metadata and phone numbers cannot",async()=>{
   const e=await make("approval_required"),targeted=await invite(e,a),phone=await invite(e,b,true);
   for(const forged of [targeted.hash,Buffer.from(targeted.hash,"hex").toString("base64url")])assert.equal((await a.client.rpc("accept_event_invitation",{p_token:forged,p_display_name:"Fictional",p_expected_version:e.version})).error?.code,"P1002","stored digests are not registration credentials");
   assert.equal((await context(a,phone)).data.state,"phone_unavailable");assert.equal((await context(b,targeted)).data.state,"identity_mismatch");
   assert.equal((await join(b,targeted)).error?.code,"P1004");assert.equal((await b.client.auth.updateUser({data:{email:a.email,email_verified:true}})).error,null);assert.equal((await join(b,targeted)).error?.code,"P1004");
   assert.equal((await join(a,phone)).error?.code,"P1003");assert.equal((await a.client.rpc("decline_event_invitation",{p_token:phone.token})).error?.code,"P1003");
   const r=await join(a,targeted);assert.ok(!r.error);assert.equal(r.data.membership.approval_status,"not_required");assert.equal((await requests(e)).length,0);assert.equal(sql(`select (status='claimed' and claimed_by=${literal(a.id)} and claimed_at is not null) from public.invitations where id=${literal(targeted.id)};`),"t");
   assert.ok(!(await join(a,targeted,1)).error);assert.equal((await join(b,targeted)).error?.code,"P1004");
   const another=await invite(e,a);assert.ok(!(await join(a,another,1)).error);assert.equal(sql(`select status from public.invitations where id=${literal(another.id)};`),"active","already registered does not consume another invitation");
   const unconfirmed=await invite(e,unverified);sql(`update auth.users set email_confirmed_at=null where id=${literal(unverified.id)};`);assert.equal((await join(unverified,unconfirmed)).error?.code,"P1001");sql(`update auth.users set email_confirmed_at=clock_timestamp() where id=${literal(unverified.id)};`);
  });
  await t.test("a targeted email selection can resolve an existing general request without duplicate membership",async()=>{
   const e=await make("approval_required"),general=await invite(e);assert.ok(!(await join(a,general)).error);const original=(await workspace(a,e)).membership.id;
   const selected=await invite(e,a);const r=await join(a,selected,(await view(e)).version);assert.ok(!r.error);assert.equal(r.data.membership.id,original);assert.equal(r.data.membership.approval_status,"not_required");assert.equal((await requests(e))[0].resolution_source,"individual_invitation");assert.equal((await view(e)).occupied_places,1);
  });
  await t.test("verified individual decline is terminal and general dismissal creates nothing",async()=>{
   const e=await make(),target=await invite(e,a),general=await invite(e);assert.equal((await b.client.rpc("decline_event_invitation",{p_token:target.token})).error?.code,"P1004");
   for(let n=0;n<2;n++)assert.equal((await a.client.rpc("decline_event_invitation",{p_token:target.token})).data.state,"declined");assert.equal(sql(`select declined_at is not null from public.invitations where id=${literal(target.id)};`),"t");assert.equal((await join(a,target)).error?.code,"P1002");
   assert.equal((await a.client.rpc("decline_event_invitation",{p_token:general.token})).data.state,"dismissed");assert.equal((await view(e)).occupied_places,0);assert.equal((await workspace(a,e)),undefined);
  });
  await t.test("withdrawal preserves history, releases capacity, closes pending requests and protects organiser ownership",async()=>{
   for(const mode of ["open","approval_required"]){const e=await make(mode),link=await invite(e);const joined=await join(a,link);assert.ok(!joined.error);let r=await workspace(a,e);assert.ok(!(await withdraw(a,r)).error);assert.ok(!(await withdraw(a,r)).error);assert.equal((await view(e)).occupied_places,0);assert.equal((await workspace(a,e)).membership.membership_status,"withdrawn");assert.ok(!(await join(a,link)).error);assert.equal((await workspace(a,e)).membership.membership_status,"withdrawn");if(mode==="approval_required")assert.equal((await requests(e))[0].status,"withdrawn");}
   const e=await make("open",{organiser_participates:true}),own=(await owner.client.rpc("participant_workspace",{p_event_id:e.id})).data[0];assert.equal((await withdraw(owner,own)).error?.code,"P1005");assert.equal((await view(e)).viewer_is_participant,true);
  });
  await t.test("inactive, anonymous, unrelated and participant mutations fail through real JWT/REST boundaries",async()=>{
   const e=await make("approval_required"),link=await invite(e);await join(a,link);const r=(await requests(e))[0],m=await workspace(a,e);
   for(const client of [fixture.publicClient(),fixture.admin])for(const [name,args] of [["participant_workspace",{}],["accept_event_invitation",{p_token:link.token,p_display_name:"Fictional",p_expected_version:2}],["event_join_requests",{p_event_id:e.id}]])assert.equal((await client.rpc(name,args)).error?.code,"42501");
   for(const client of [owner.client,a.client,b.client,fixture.publicClient(),fixture.admin]){assert.equal((await client.from("join_requests").select("*")).error?.code,"42501");assert.equal((await client.from("join_requests").insert({event_id:e.id,member_id:m.membership.id,invitation_id:link.id})).error?.code,"42501");assert.equal((await client.from("event_members").update({is_organiser:true}).eq("id",m.membership.id)).error?.code,"42501");}
   for(const user of [a,other]){assert.equal((await user.client.rpc("event_join_requests",{p_event_id:e.id})).error?.code,"P0002");assert.equal((await user.client.rpc("review_join_request",{p_request_id:r.id,p_expected_version:1,p_expected_event_version:3,p_decision:"approved"})).error?.code,"P0002");}
   assert.equal((await b.client.rpc("withdraw_event_membership",{p_member_id:m.membership.id,p_expected_version:1,p_expected_event_version:3})).error?.code,"P0002");
   for(const state of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${state}' where id=${literal(inactive.id)};`);assert.equal((await join(inactive,link)).error?.code,"42501");sql(`update public.profiles set account_status='${state}' where id=${literal(owner.id)};`);assert.equal((await review(r,awaitObject(e,3))).error?.code,"42501");sql(`update public.profiles set account_status='active' where id=${literal(owner.id)};`);}
   sql(`update public.profiles set account_status='active' where id=${literal(inactive.id)};`);sql(`update public.profiles set account_status='suspended' where id=${literal(a.id)};`);assert.equal((await review(r,await view(e))).error?.code,"P1008");assert.equal((await withdraw(a,m)).error?.code,"42501");sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);
  });
  await t.test("closed, expired, revoked, cancelled and post-draw registrations leave no partial changes",async()=>{
   const e=await make(),link=await invite(e,a);let current=await view(e);await manage(current,"close");assert.equal((await join(a,link,(await view(e)).version)).error?.code,"P1007");current=await view(e);await manage(current,"reopen");
   sql(`update public.invitations set created_at=clock_timestamp()-interval '8 days',expires_at=clock_timestamp()-interval '1 day' where id=${literal(link.id)};`);assert.equal((await join(a,link,(await view(e)).version)).error?.code,"P1002");assert.equal((await workspace(a,e)),undefined);assert.equal(sql(`select claimed_by is null from public.invitations where id=${literal(link.id)};`),"t");
   const general=await invite(e);await owner.client.rpc("revoke_event_invitation",{p_invitation_id:general.id,p_expected_version:1});assert.equal((await join(a,general)).error?.code,"P1002");
   const final=await invite(e,a);current=await view(e);await manage(current,"cancel");assert.equal((await join(a,final,(await view(e)).version)).error?.code,"P1007");
   const post=await make("approval_required"),p=await invite(post);await join(a,p);const req=(await requests(post))[0];sql(`update public.events set status='draw_completed' where id=${literal(post.id)};`);assert.equal((await review(req,await view(post))).error?.code,"P1005");assert.equal((await withdraw(a,await workspace(a,post))).error?.code,"P1005");assert.equal((await join(b,p,(await view(post)).version)).error?.code,"P1007");
  });
  await t.test("two direct registrations compete for one place on distinct PostgreSQL connections",async()=>{
   const e=await make("open",{organiser_participates:true}),link=await invite(e);await join(a,link);const v=(await view(e)).version;
   const r=await concurrentOnEvent(e.id,[()=>join(b,link,v),()=>join(c,link,v)]);assert.equal(r.filter(x=>!x.error).length,1);assert.equal(r.find(x=>x.error).error.code,"P1006");assert.equal((await view(e)).occupied_places,3);
  });
  await t.test("two pending approvals compete for one place on distinct connections",async()=>{
   const e=await make("approval_required",{organiser_participates:true}),g=await invite(e),selected=await invite(e,a);await join(a,selected);await join(b,g,(await view(e)).version);await join(c,g,(await view(e)).version);const rows=await requests(e),v=await view(e);
   const r=await concurrentOnEvent(e.id,[()=>review(rows[0],v),()=>review(rows[1],v)]);assert.equal(r.filter(x=>!x.error).length,1);assert.ok(["40001","P1006"].includes(r.find(x=>x.error).error.code));assert.equal((await view(e)).occupied_places,3);assert.equal((await requests(e)).filter(r=>r.status==="pending").length,1);
  });
  await t.test("mixed direct registration and approval cannot oversubscribe",async()=>{
   const e=await make("approval_required",{organiser_participates:true}),g=await invite(e),aLink=await invite(e,a);await join(a,aLink);await join(b,g,(await view(e)).version);const r=(await requests(e))[0],cLink=await invite(e,c),v=await view(e);
   const result=await concurrentOnEvent(e.id,[()=>review(r,v),()=>join(c,cLink,v.version)]);assert.equal(result.filter(x=>!x.error).length,1);assert.equal((await view(e)).occupied_places,3);if(result[1].error)assert.equal(sql(`select status from public.invitations where id=${literal(cLink.id)};`),"active");
  });
  await t.test("participation and capacity edits share the same lock with registration",async()=>{
   const e=await make(),g=await invite(e);await join(a,g);await join(b,g,(await view(e)).version);let v=await view(e);
   let r=await concurrentOnEvent(e.id,[()=>join(c,g,v.version),()=>owner.client.rpc("update_published_event",{p_event_id:e.id,p_expected_version:v.version,p_patch:{organiser_participates:true}})]);assert.equal(r.filter(x=>!x.error).length,1);assert.equal((await view(e)).occupied_places,3);assert.equal(sql(`select m.is_participant=e.organiser_participates from public.events e join public.event_members m on m.event_id=e.id and m.is_organiser where e.id=${literal(e.id)};`),"t");
   const f=await make("open",{participant_limit:4,organiser_participates:true}),link=await invite(f);await join(a,link);await join(b,link,(await view(f)).version);v=await view(f);
   r=await concurrentOnEvent(f.id,[()=>join(c,link,v.version),()=>owner.client.rpc("update_published_event",{p_event_id:f.id,p_expected_version:v.version,p_patch:{participant_limit:3}})]);assert.equal(r.filter(x=>!x.error).length,1);const actual=await view(f);assert.ok(actual.occupied_places<=actual.participant_limit);
  });
  await t.test("close/cancel racing with acceptance has a valid serialised outcome",async()=>{
   for(const action of ["close","cancel"]){const e=await make(),link=await invite(e);const r=await concurrentOnEvent(e.id,[()=>join(a,link),()=>manage(e,action)]);assert.equal(r.filter(x=>!x.error).length,1);const actual=await view(e);assert.ok(actual.status==="registration_open" ? actual.occupied_places===1 : actual.occupied_places===0);}
  });
  await t.test("revocation and individual claiming serialize; repeated concurrent self-claims recover one result",async()=>{
   let e=await make(),link=await invite(e,a);let r=await concurrentOnEvent(e.id,[()=>join(a,link),()=>owner.client.rpc("revoke_event_invitation",{p_invitation_id:link.id,p_expected_version:1})]);assert.equal(r.filter(x=>!x.error).length,1);assert.ok(["claimed","revoked"].includes(sql(`select status from public.invitations where id=${literal(link.id)};`)));
   e=await make();link=await invite(e,a);r=await concurrentOnEvent(e.id,[()=>join(a,link),()=>join(a,link)]);assert.ok(r.every(x=>!x.error));assert.equal(new Set(r.map(x=>x.data.membership.id)).size,1);assert.equal((await view(e)).occupied_places,1);
  });
  await t.test("full events reject new pending requests and failed individual claims do not consume invitations",async()=>{
   const e=await make("approval_required",{organiser_participates:true}),aLink=await invite(e,a),bLink=await invite(e,b),g=await invite(e),target=await invite(e,c);await join(a,aLink);await join(b,bLink,(await view(e)).version);
   assert.equal((await join(c,target,(await view(e)).version)).error?.code,"P1006");assert.equal((await join(d,g,(await view(e)).version)).error?.code,"P1006");assert.equal((await requests(e)).length,0);assert.equal(sql(`select status from public.invitations where id=${literal(target.id)};`),"active");
  });
  await t.test("same-event invitation FKs and shared-history retention remain enforced",async()=>{
   const e=await make(),f=await make(),g=await invite(e);await join(a,g);const m=(await workspace(a,e)).membership;
   const failed=await fixture.admin.auth.admin.deleteUser(a.id);assert.ok(failed.error,"shared membership prevents identity cascade");
   assert.equal(sql(`select condeferrable and condeferred from pg_constraint where conname='event_members_invitation_same_event';`),"t");
   assert.equal((await other.client.rpc("participant_workspace",{p_event_id:f.id})).data.length,0);
   assert.equal((await b.client.rpc("withdraw_event_membership",{p_member_id:m.id,p_expected_version:1,p_expected_event_version:3})).error?.code,"P0002");
  });
 }finally{if(owned.length)sql(`delete from public.events where id in (${owned.map(literal).join(",")});`);await fixture.cleanup();}
});
function awaitObject(e,version){return {...e,version};}
