import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {spawnSync} from "node:child_process";
import {localAuth} from "../support/local-auth.mjs";
const literal=id=>{assert.match(id,/^[a-f0-9-]{36}$/);return `'${id}'`;};
function sql(input){const r=spawnSync("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{input,encoding:"utf8",windowsHide:true});if(r.status!==0)throw new Error("Scoped management fixture SQL failed (details withheld)");return r.stdout.trim();}
test("real local JWTs enforce organiser management, lifecycle, privacy and capacity",async t=>{
  const fixture=localAuth(),users=[],owned=[];let id,version;
  try{
    for(let i=0;i<8;i++){
      const email=fixture.email(),password=`${randomUUID()}-Aa1!`,created=await fixture.admin.auth.admin.createUser({email,password,email_confirm:true});
      assert.ok(!created.error&&created.data.user,"fictional Auth identity created");const user={id:created.data.user.id,client:fixture.publicClient()};users.push(user);
      if(i<3)assert.ok(!(await user.client.auth.signInWithPassword({email,password})).error,"genuine Auth JWT obtained");
    }
    const [a,b,c,d,pending,withdrawn,rejected,removed]=users;
    const view=async(client=a.client,target=id)=>{const r=await client.rpc("event_workspace",{p_event_id:target});assert.ok(!r.error);return r.data[0];};
    const update=patch=>a.client.rpc("update_published_event",{p_event_id:id,p_expected_version:version,p_patch:patch});
    const manage=(action,reason,expected=version,client=a.client)=>client.rpc("manage_event_registration",{p_event_id:id,p_expected_version:expected,p_action:action,...(reason===undefined ? {} : {p_reason:reason})});
    async function create(client,config={}){const r=await client.rpc("create_draft_event",{p_creation_key:randomUUID(),p_config:config});assert.ok(!r.error);owned.push(r.data[0].event_id);return r.data[0];}
    const draft=await create(a.client,{name:"Fictional management exchange",timezone:"UTC",exchange_type:"physical",organiser_participates:true,participant_limit:5});id=draft.event_id;version=draft.version;
    const published=await a.client.rpc("publish_draft_event",{p_event_id:id,p_expected_version:version});assert.ok(!published.error);version=published.data.version;
    await create(b.client,{name:"Other organiser draft"});
    sql(`begin;
      insert into public.event_members(event_id,user_id,display_name) values(${literal(id)},${literal(c.id)},'Fictional confirmed member');
      insert into public.event_members(event_id,user_id,display_name,approval_status,approved_at) values(${literal(id)},${literal(d.id)},'Fictional approved member','approved',now());
      insert into public.event_members(event_id,user_id,display_name,approval_status) values(${literal(id)},${literal(pending.id)},'Fictional pending member','pending');
      insert into public.event_members(event_id,user_id,display_name,membership_status) values(${literal(id)},${literal(withdrawn.id)},'Fictional withdrawn member','withdrawn');
      insert into public.event_members(event_id,user_id,display_name,approval_status) values(${literal(id)},${literal(rejected.id)},'Fictional rejected member','rejected');
      insert into public.event_members(event_id,user_id,display_name,membership_status,removed_at,removal_reason) values(${literal(id)},${literal(removed.id)},'Fictional removed member','removed',now(),'Confidential fixture removal note');
      update public.events set version=version+1 where id=${literal(id)};commit;`);version=(await view()).version;
    await t.test("owner/participant views deduplicate dual roles and use authoritative capacity",async()=>{
      const owner=await view();assert.equal(owner.viewer_is_organiser,true);assert.equal(owner.viewer_is_participant,true);assert.equal(owner.occupied_places,3);assert.equal(owner.available_places,2);assert.equal(owner.registration_availability,"available");assert.ok(owner.server_now);
      const ownList=await a.client.rpc("event_workspace",{});assert.equal(ownList.data.filter(e=>e.id===id).length,1);
      const participant=await view(c.client);assert.equal(participant.viewer_is_organiser,false);assert.equal(participant.viewer_is_participant,true);assert.ok(!("cancellation_reason" in participant));assert.equal(await view(b.client),undefined);
      for(const name of ["creation_key","creation_request_hash","management_receipt","organiser_id"])assert.ok(!(name in owner));
    });
    await t.test("People returns actual safe membership fields without account identifiers or notes",async()=>{
      const result=await a.client.rpc("event_members_safe",{p_event_id:id});assert.ok(!result.error);assert.equal(result.data.length,7);
      for(const member of result.data)for(const name of ["user_id","removal_reason","notification_email","email","cancellation_reason"])assert.ok(!(name in member));
      assert.equal((await c.client.rpc("event_members_safe",{p_event_id:id})).error?.code,"P0002");assert.equal((await b.client.rpc("event_members_safe",{p_event_id:id})).error?.code,"P0002");
    });
    await t.test("published edits preserve exact money, date-only and DST occurrence intent",async()=>{
      let r=await update({name:"Fictional \u674e managed exchange",budget_type:"range",budget_min:"0.00",budget_max:"999999999999.99",currency:"GBP",exchange_date:"2027-11-07",exchange_time:"01:30",exchange_at:"2027-11-07T06:30:00Z",timezone:"America/New_York"});
      assert.ok(!r.error);version=r.data.version;assert.equal(r.data.budget_max,"999999999999.99");assert.equal(r.data.exchange_time,"01:30:00");
      r=await update({exchange_time:null,exchange_at:null});assert.ok(!r.error);version=r.data.version;assert.equal(r.data.exchange_date,"2027-11-07");assert.equal(r.data.exchange_at,null);
      const noop=await update({});assert.ok(!noop.error);assert.equal(noop.data.version,version);
      assert.equal((await update({budget_max:"1.001"})).error?.code,"22023");assert.equal((await update({budget_min:"20",budget_max:"10"})).error?.code,"22023");
    });
    await t.test("capacity reductions and organiser flags remain atomic",async()=>{
      assert.equal((await update({participant_limit:2})).error?.code,"22023");
      let r=await update({participant_limit:3,organiser_participates:false});assert.ok(!r.error);version=r.data.version;assert.equal((await view()).occupied_places,2);
      sql(`begin;update public.event_members set approval_status='approved',approved_at=now() where event_id=${literal(id)} and user_id=${literal(pending.id)};update public.events set version=version+1 where id=${literal(id)};commit;`);version=(await view()).version;
      assert.equal((await view()).registration_availability,"full");assert.equal((await update({organiser_participates:true})).error?.code,"22023");
      assert.equal((await view()).organiser_participates,false);assert.equal(sql(`select is_participant from public.event_members where event_id=${literal(id)} and is_organiser;`),"f");
      r=await update({participant_limit:4,organiser_participates:true});assert.ok(!r.error);version=r.data.version;assert.equal((await view()).occupied_places,4);
      assert.equal((await update({participant_limit:3})).error?.code,"22023");
    });
    await t.test("protected fields, participant and cross-owner mutation attempts fail",async()=>{
      for(const patch of [{organiser_id:b.id},{id:randomUUID()},{status:"cancelled"},{version:999},{cancelled_at:null},{cancellation_reason:"Forged"},{management_receipt:{}},{published_at:null},{archived_at:null},{identity_revealed_at:null},{creation_key:randomUUID()},{is_participant:false}])assert.equal((await update(patch)).error?.code,"22023");
      for(const client of [b.client,c.client]){
        assert.equal((await client.rpc("update_published_event",{p_event_id:id,p_expected_version:version,p_patch:{name:"Forbidden"}})).error?.code,"P0002");
        for(const action of ["close","reopen","cancel"])assert.equal((await manage(action,"Hidden note",version,client)).error?.code,"P0002");
      }
      assert.equal((await a.client.from("events").select("cancellation_reason").eq("id",id)).error?.code,"42501");
      assert.equal((await a.client.from("events").update({status:"cancelled"}).eq("id",id)).error?.code,"42501");
      for(const client of [fixture.publicClient(),fixture.admin])for(const [name,args] of [["event_workspace",{}],["event_members_safe",{p_event_id:id}],["update_published_event",{p_event_id:id,p_expected_version:version,p_patch:{}}],["manage_event_registration",{p_event_id:id,p_expected_version:version,p_action:"close"}]])assert.equal((await client.rpc(name,args)).error?.code,"42501");
    });
    await t.test("inactive owners lose all management reads and writes",async()=>{
      for(const state of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${state}' where id=${literal(a.id)};`);
        assert.equal((await a.client.rpc("event_workspace",{})).error?.code,"42501");assert.equal((await update({name:"Forbidden"})).error?.code,"42501");assert.equal((await manage("close")).error?.code,"42501");}
      sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);
    });
    await t.test("concurrent settings/lifecycle requests have one versioned winner",async()=>{
      const result=await Promise.all([update({description:"Concurrent settings edit"}),manage("close")]);assert.equal(result.filter(r=>!r.error).length,1);assert.equal(result.find(r=>r.error).error.code,"40001");version=(await view()).version;
      if((await view()).status==="registration_closed"){const r=await manage("reopen");assert.ok(!r.error);version=r.data.version;}
    });
    await t.test("close/reopen retries preserve all memberships and advance once",async()=>{
      const members=sql(`select count(*) from public.event_members where event_id=${literal(id)};`),previous=version;
      let result=await Promise.all([manage("close"),manage("close"),manage("close")]);assert.ok(result.every(r=>!r.error));assert.ok(result.every(r=>r.data.version===previous+1));version=previous+1;
      assert.equal(sql(`select count(*) from public.event_members where event_id=${literal(id)};`),members);
      result=await manage("reopen");assert.ok(!result.error);const replay=await manage("reopen");assert.ok(!replay.error);assert.equal(replay.data.version,result.data.version);version=result.data.version;
    });
    await t.test("deadline expiry uses DB time without mutating stored status; reopening requires correction",async()=>{
      sql(`update public.events set registration_deadline=clock_timestamp()-interval '1 second',version=version+1 where id=${literal(id)};`);let current=await view();version=current.version;
      assert.equal(current.status,"registration_open");assert.equal(current.registration_availability,"deadline_passed");assert.ok(Date.parse(current.registration_deadline)<Date.parse(current.server_now));
      let result=await manage("close");assert.ok(!result.error);version=result.data.version;const before=await view();assert.equal((await manage("reopen")).error?.code,"22023");assert.deepEqual((await view()).version,before.version);
      result=await update({registration_deadline:null});assert.ok(!result.error);version=result.data.version;result=await manage("reopen");assert.ok(!result.error);version=result.data.version;
    });
    await t.test("published cancellation requires a reason, retains history and hides private notes",async()=>{
      const members=sql(`select count(*) from public.event_members where event_id=${literal(id)};`);
      assert.equal((await manage("cancel")).error?.code,"22023");const previous=version,reason="Confidential fictional cancellation note";
      const results=await Promise.all([manage("cancel",reason),manage("cancel",reason)]);assert.ok(results.every(r=>!r.error));assert.ok(results.every(r=>r.data.version===previous+1));
      const owner=await view(),participant=await view(c.client);assert.equal(owner.status,"cancelled");assert.ok(owner.cancelled_at);assert.equal(owner.cancellation_reason,reason);assert.ok(!("cancellation_reason" in participant));assert.equal(participant.status,"cancelled");
      assert.equal((await manage("cancel","Different retry reason")).error?.code,"40001");version=owner.version;
      for(const action of ["close","reopen","cancel"])assert.equal((await manage(action,action==="cancel"?reason:undefined)).error?.code,"55000");
      assert.equal((await update({name:"Cancelled edit"})).error?.code,"55000");assert.equal((await a.client.rpc("publish_draft_event",{p_event_id:id,p_expected_version:version})).error?.code,"55000");assert.equal(sql(`select count(*) from public.event_members where event_id=${literal(id)};`),members);
    });
    await t.test("draft cancellation and post-draw rejection preserve existing contracts",async()=>{
      const draft=await create(a.client);const result=await a.client.rpc("manage_event_registration",{p_event_id:draft.event_id,p_expected_version:1,p_action:"cancel"});assert.ok(!result.error);assert.equal(result.data.status,"cancelled");
      assert.equal((await a.client.rpc("update_draft_event",{p_event_id:draft.event_id,p_expected_version:2,p_patch:{name:"Forbidden"}})).error?.code,"55000");
      const post=await create(a.client,{name:"Fictional post-draw fixture",timezone:"UTC",exchange_type:"physical"});
      sql(`update public.events set status='draw_completed',version=version+1 where id=${literal(post.event_id)};`);
      for(const action of ["close","reopen","cancel"])assert.equal((await a.client.rpc("manage_event_registration",{p_event_id:post.event_id,p_expected_version:2,p_action:action,p_reason:action==="cancel"?"Confidential note":undefined})).error?.code,"55000");
      assert.equal((await a.client.rpc("update_published_event",{p_event_id:post.event_id,p_expected_version:2,p_patch:{}})).error?.code,"55000");
    });
  } finally {
    if(users.length)sql(`delete from public.events where organiser_id in (${users.map(u=>literal(u.id)).join(",")});`);
    await fixture.cleanup();
  }
});
