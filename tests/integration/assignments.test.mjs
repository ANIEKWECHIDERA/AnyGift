import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {registrationSql as sql,literal,concurrentOnEvent} from "../support/registration-concurrency.mjs";
import {prepareAssignmentEvent,assembly,cleanupAssignments,independentSql} from "../support/assignment-fixture.mjs";

test("confidential assignment foundation: genuine JWT privacy, durable lifecycle and independent database races",async t=>{
 const f=await membershipFixture(7),[owner,a,,,d,other,extra]=f.users;
 let main;
 const cleanProjection=(value,drawId)=>{const json=JSON.stringify(value);for(const forbidden of [drawId,"giver_member_id","recipient_member_id","active_draw_id","first_draw_id","first_draw_at","algorithm_version","CONFIDENTIAL_GIFT_CANARY"])assert.ok(!json.includes(forbidden),"Public projection omits confidential draw data");};
 try{
 main=await prepareAssignmentEvent(f);
 await t.test("valid fixture commits a complete initial result and permanent event references",()=>{
  assert.equal(sql(`select count(*)=3 and count(distinct giver_member_id)=3 and count(distinct recipient_member_id)=3 from private.assignments where draw_id=${literal(main.drawId)};`),"t");
  assert.equal(sql(`select first_draw_id=active_draw_id and first_draw_at is not null and status='draw_completed' from public.events where id=${literal(main.event.id)};`),"t");
 });
 await t.test("anonymous, organiser, participating organiser, participants, unrelated and inactive JWTs cannot read or mutate storage",async()=>{
  const participating=await prepareAssignmentEvent(f,{participating:true});
  for(const user of [null,...f.users])for(const table of ["draw_runs","draw_members","assignments"]){
   const client=user?.client??f.auth.publicClient();
   for(const schema of [client,client.schema("private")]){
    assert.ok((await schema.from(table).select("*")).error,"Raw REST draw SELECT denied");
    assert.ok((await schema.from(table).insert({id:randomUUID()})).error,"Raw REST draw INSERT denied");
   }
  }
  for(const table of ["draw_runs","draw_members","assignments"])assert.ok((await f.auth.admin.schema("private").from(table).select("*")).error,"Service does not expose private storage");
  for(const status of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${status}' where id=${literal(a.id)};`);try{assert.ok((await a.client.schema("private").from("assignments").select("*")).error);assert.ok((await f.call(a,"participant_workspace",{p_event_id:main.event.id})).error);}finally{sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);}}
  cleanProjection(f.ok(await f.call(owner,"event_draw_readiness",{p_event_id:participating.event.id})),participating.drawId);
 });
 await t.test("pending, removed and withdrawn identities have no privileged assignment pathway",async()=>{
  const e=await f.make({participant_limit:8}),link=await f.invite(e);f.ok(await f.join(d,e,link));f.ok(await f.join(other,e,link));f.ok(await f.remove(e,(await f.workspace(d,e)).membership));f.ok(await f.withdraw(other,e,(await f.workspace(other,e)).membership));
  f.ok(await f.call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:(await f.view(e)).version,p_patch:{registration_mode:"approval_required"}}));f.ok(await f.join(extra,e,link));assert.equal((await f.requests(e))[0].status,"pending");
  for(const user of [d,other,extra])for(const table of ["assignments","draw_members","draw_runs"])assert.ok((await user.client.schema("private").from(table).select("*")).error);
 });
 await t.test("private validators and maintenance helpers are unavailable to ordinary RPC and direct role execution",async()=>{
  for(const client of [f.auth.publicClient(),owner.client,a.client,f.auth.admin])for(const name of ["validate_assignment_candidate","assert_draw_integrity","assignment_maintenance"]){assert.ok((await client.rpc(name,{p_event_id:main.event.id})).error);assert.ok((await client.schema("private").rpc(name,{})).error);}
  const result=await independentSql(`begin;set local role authenticated;set local anygift.assignment_maintenance='on';select private.assignment_maintenance();commit;`);assert.equal(result.code,"42501");
  const authRole=await independentSql(`begin;set local role authenticator;set local anygift.assignment_maintenance='on';select private.assignment_maintenance();commit;`);assert.equal(authRole.code,"42501");
 });
 await t.test("ordinary event columns retain access while all three protected references reject SELECT and updates",async()=>{
  assert.ok(!(await f.auth.admin.from("events").select("id").eq("id",main.event.id)).error);
  for(const user of [owner,a])for(const name of ["active_draw_id","first_draw_id","first_draw_at"]){assert.ok((await user.client.from("events").select(name).eq("id",main.event.id)).error);assert.ok((await user.client.from("events").update({[name]:null}).eq("id",main.event.id)).error);}
  assert.ok((await f.auth.admin.from("events").select("first_draw_id")).error);
 });
 await t.test("readiness, My Events, People, participant Home, gifting and public previews omit assignments",async()=>{
  for(const [user,name,args] of [[owner,"event_draw_readiness",{p_event_id:main.event.id}],[owner,"event_workspace",{}],[owner,"event_workspace",{p_event_id:main.event.id}],[owner,"event_members_for_organiser",{p_event_id:main.event.id}],[a,"participant_workspace",{p_event_id:main.event.id}],[a,"my_gift_profile",{p_event_id:main.event.id}],[null,"preview_invitation",{p_token_hash:createHash("sha256").update(main.link.token).digest("hex")}]]){
   const r=user?await f.call(user,name,args):await f.auth.publicClient().rpc(name,args);if(name==="my_gift_profile"){assert.ok(r.error,"Existing post-draw gifting access is unavailable");cleanProjection(r.error,main.drawId);continue;}assert.ok(!r.error,`Existing projection ${name} remains available`);if(name!=="my_gift_profile")cleanProjection(r.data,main.drawId);else{assert.ok(!JSON.stringify(r.data).includes(main.drawId));assert.ok(!JSON.stringify(r.data).includes("recipient_member_id"));}
  }
  assert.ok((await f.call(a,"my_gift_profile",{p_event_id:main.event.id,p_member_id:randomUUID()})).error,"No recipient selector overload");
  const ready=f.ok(await f.call(owner,"event_draw_readiness",{p_event_id:main.event.id}));assert.equal(ready.matching_feasibility,"not_evaluated");assert.equal(ready.readiness_available,false);
 });
 await t.test("all ordinary registration/settings operations reject valid durable history",async()=>{
  const e=main.event,version=(await f.view(e)).version,m=(await f.workspace(a,e)).membership;
  for(const action of [()=>f.invite(e),()=>f.join(d,e,main.link),()=>f.join(d,e,main.individual),()=>f.withdraw(a,e,m),()=>f.remove(e,m),()=>f.manage(e,"reopen"),()=>f.call(owner,"publish_draft_event",{p_event_id:e.id,p_expected_version:version}),()=>f.call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:version,p_patch:{name:"Forbidden replacement"}})]){
   let failed=false;try{const r=await action();failed=Boolean(r?.error);}catch{failed=true;}assert.equal(failed,true,"Post-draw ordinary mutation rejected");
  }
  const forged=await f.call(owner,"authorise_member_rejoining",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:version,p_request_id:randomUUID()});assert.ok(forged.error);
  assert.equal(sql(`select count(*) from private.assignments where draw_id=${literal(main.drawId)};`),"3");
 });
 await t.test("durable history refuses lifecycle rollback and survives account eligibility changes without event version changes",async()=>{
  const e=literal(main.event.id),version=(await f.view(main.event)).version;
  for(const change of ["status='registration_open'","first_draw_id=null,first_draw_at=null","active_draw_id=null,version=version+1","name='Forbidden settings'"]){const r=await independentSql(`begin;update public.events set ${change} where id=${e};commit;`);assert.equal(r.ok,false);assert.equal(r.code,"23514");}
  sql(`update public.profiles set account_status='suspended' where id=${literal(a.id)};`);try{assert.equal((await f.view(main.event)).version,version);assert.equal(sql(`select count(*) from private.draw_members where draw_id=${literal(main.drawId)};`),"3");}finally{sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);}
 });
 await t.test("previously authorised rejoining and resolved approval cannot add members after durable first history",async()=>{
  const x=await prepareAssignmentEvent(f,{commit:false}),e=x.event;
  f.ok(await f.join(d,e,x.link));f.ok(await f.remove(e,(await f.workspace(d,e)).membership));
  const removed=(await f.workspace(d,e)).membership,grant=f.ok(await f.authorise(e,removed));
  f.ok(await f.call(owner,"update_published_event",{p_event_id:e.id,p_expected_version:(await f.view(e)).version,p_patch:{registration_mode:"approval_required"}}));
  f.ok(await f.join(extra,e,x.link));const pending=(await f.requests(e))[0];f.ok(await f.review(e,pending,"rejected"));
  const rejected=(await f.requests(e)).find(r=>r.id===pending.id);assert.equal(rejected.status,"rejected");
  sql(`begin;${assembly(e.id,x.drawId)}commit;`);
  assert.ok((await f.accept(d,e,removed,grant)).error,"Existing account-bound authorisation cannot reopen registration");
  assert.ok((await f.authorise(e,removed)).error,"New rejoining authorisation rejected");
  assert.ok((await f.review(e,rejected,"approved")).error,"Resolved application cannot be revived after drawing");
  assert.equal(sql(`select count(*) from private.draw_members where draw_id=${literal(x.drawId)};`),"3");
 });
 await t.test("competing complete initial assemblies serialize; exactly one commits and no partial loser remains",async()=>{
  const x=await prepareAssignmentEvent(f,{commit:false}),ids=[randomUUID(),randomUUID()];
  const results=await concurrentOnEvent(x.event.id,ids.map(id=>()=>independentSql(`begin;${assembly(x.event.id,id)}commit;`)));
  assert.equal(results.filter(r=>r.ok).length,1);assert.equal(results.find(r=>!r.ok).code,"23505");
  assert.equal(sql(`select count(*) from private.draw_runs where event_id=${literal(x.event.id)};`),"1");assert.equal(sql(`select count(*) from private.assignments where event_id=${literal(x.event.id)};`),"3");
 });
 for(const kind of ["giver","recipient","reciprocal","roster"])await t.test(`two independent competing ${kind} inserts cannot corrupt a valid committed draw`,async()=>{
  const e=literal(main.event.id),d=literal(main.drawId),members=JSON.parse(sql(`select json_agg(member_id order by member_id) from private.draw_members where draw_id=${d};`));const edge=JSON.parse(sql(`select json_build_array(giver_member_id,recipient_member_id) from private.assignments where draw_id=${d} order by giver_member_id limit 1;`));
  const other=members.find(m=>!edge.includes(m));let source;
  if(kind==="roster")source=`insert into private.draw_members(draw_id,event_id,member_id,gifting_epoch) values(${d},${e},${literal(edge[0])},1);`;
  else{const giver=kind==="giver"?edge[0]:kind==="recipient"?other:edge[1],recipient=kind==="giver"?other:kind==="recipient"?edge[1]:edge[0];source=`insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) values(${e},${d},${literal(giver)},${literal(recipient)});`;}
  const results=await concurrentOnEvent(main.event.id,[()=>independentSql(`begin;${source}commit;`),()=>independentSql(`begin;${source}commit;`)]);assert.ok(results.every(r=>!r.ok&&r.code==="23505"));assert.equal(sql(`select count(*) from private.assignments where draw_id=${d};`),"3");
 });
 await t.test("failed incomplete committed transaction rolls back all draw records",async()=>{
  const x=await prepareAssignmentEvent(f,{commit:false}),e=literal(x.event.id);
  const r=await independentSql(`begin;insert into private.draw_runs(event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by) select id,1,'initial',3,'fictional-incomplete',organiser_id from public.events where id=${e};commit;`);assert.equal(r.code,"23514");assert.equal(sql(`select count(*) from private.draw_runs where event_id=${e};`),"0");assert.equal((await f.view(x.event)).status,"registration_open");
 });
 }finally{await cleanupAssignments(f);}
});
