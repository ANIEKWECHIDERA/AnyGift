import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { status } from "../../scripts/supabase-local.mjs";

const uuid = (value) => { if (!/^[a-f0-9-]{36}$/.test(value)) throw new Error("Invalid synthetic fixture UUID"); return `'${value}'`; };
function sql(source) {
  const result=spawnSync("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{input:source,encoding:"utf8",windowsHide:true});
  if(result.status!==0)throw new Error("Scoped event-fixture SQL failed (details withheld)");
  return result.stdout.trim();
}

test("local JWT/REST event foundation enforces atomic creation, retry isolation, permissions and retention",async(t)=>{
  const values=status(), url=new URL(values.API_URL);
  assert.ok(url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname),"fixtures must use loopback");
  const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const admin=createClient(url.origin,values.SECRET_KEY||values.SERVICE_ROLE_KEY,options);
  const key=values.PUBLISHABLE_KEY||values.ANON_KEY;
  const anon=createClient(url.origin,key,options), users=[];
  const creationKey=randomUUID();
  const config={name:"Fictional event foundation",organiser_participates:true,participant_limit:3,budget_type:"fixed",budget_max:25,currency:"NGN",timezone:"UTC",exchange_type:"physical",exchange_at:"2027-12-20T12:00:00Z",registration_deadline:"2027-12-01T12:00:00Z"};
  let eventA,eventB;
  try{
    for(const label of ["owner-a","owner-b","participant"]){
      const email=`events-${randomUUID()}@example.test`,password=`${randomUUID()}-Aa1!`;
      const created=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{role:"organiser",account_status:"active"}});
      assert.ok(!created.error&&created.data.user,"fictional Auth fixture created");
      const client=createClient(url.origin,key,options),user={id:created.data.user.id,client};users.push(user);
      // Test-only password obtains a genuine Auth JWT; no password product flow.
      const signed=await client.auth.signInWithPassword({email,password});assert.ok(!signed.error,"real Auth JWT issued");
      assert.ok(!(await admin.from("profiles").update({full_name:`Fictional ${label}`}).eq("id",user.id)).error);
    }
    const [a,b,c]=users;
    await t.test("concurrent identical requests create one event and one matching participating owner",async()=>{
      const results=await Promise.all(Array.from({length:6},()=>a.client.rpc("create_draft_event",{p_creation_key:creationKey,p_config:config})));
      assert.ok(results.every(result=>!result.error&&result.data?.length===1),"all actual concurrent RPCs succeeded");
      eventA=results[0].data[0].event_id;
      assert.ok(results.every(result=>result.data[0].event_id===eventA),"concurrent retries return the same event");
      assert.deepEqual(Object.keys(results[0].data[0]).sort(),["event_id","organiser_membership_id","status","version"]);
      assert.equal(results[0].data[0].status,"draft");assert.equal(results[0].data[0].version,1);
      const records=await admin.from("events").select("id,organiser_id").eq("organiser_id",a.id).eq("creation_key",creationKey);
      assert.ok(!records.error);assert.equal(records.data.length,1);assert.equal(records.data[0].organiser_id,a.id);
      const members=await admin.from("event_members").select("*").eq("event_id",eventA);
      assert.equal(members.data.length,1);assert.equal(members.data[0].user_id,a.id);assert.equal(members.data[0].is_organiser,true);assert.equal(members.data[0].is_participant,true);
    });
    await t.test("retry conflicts fail, scope is per owner and nonparticipating owner does not reserve",async()=>{
      const conflict=await a.client.rpc("create_draft_event",{p_creation_key:creationKey,p_config:{...config,name:"Conflicting fictional name"}});assert.equal(conflict.error?.code,"23505");
      const own=await b.client.rpc("create_draft_event",{p_creation_key:creationKey,p_config:{name:"Other private draft",organiser_participates:false}});
      assert.ok(!own.error&&own.data.length===1);eventB=own.data[0].event_id;assert.notEqual(eventA,eventB);
      const row=await admin.from("event_members").select("is_participant").eq("event_id",eventB).single();assert.equal(row.data.is_participant,false);
      for(const field of ["organiser_id","status","version","created_at","identity_revealed_at","creation_request_hash"]){
        const forged=await a.client.rpc("create_draft_event",{p_creation_key:randomUUID(),p_config:{[field]:b.id}});assert.equal(forged.error?.code,"22023");
      }
      const bad=await a.client.rpc("create_draft_event",{p_creation_key:randomUUID(),p_config:{participant_limit:2}});assert.equal(bad.error?.code,"22023");
      assert.equal((await admin.from("events").select("id").eq("organiser_id",a.id)).data.length,1);
    });
    await t.test("owner reads are isolated and participant access respects approval and publication",async()=>{
      const own=await a.client.from("events").select("id,name,status");assert.ok(!own.error);assert.equal(own.data.length,1);assert.equal(own.data[0].id,eventA);
      assert.deepEqual((await a.client.from("events").select("id").eq("id",eventB)).data,[]);
      assert.deepEqual((await c.client.from("events").select("id").eq("id",eventA)).data,[]);
      sql(`begin; update public.events set status='registration_open' where id=${uuid(eventA)} and organiser_id=${uuid(a.id)};
        insert into public.event_members(event_id,user_id,approval_status) values(${uuid(eventA)},${uuid(c.id)},'pending');
        insert into public.event_members(event_id,user_id,membership_status,removed_at,removal_reason) values(${uuid(eventA)},${uuid(b.id)},'removed',now(),'Fictional administrative note'); commit;`);
      assert.deepEqual((await c.client.from("events").select("id")).data,[]);
      assert.equal((await c.client.from("event_members").select("id,event_id,approval_status")).data.length,1);
      sql(`update public.event_members set approval_status='approved',approved_at=now() where event_id=${uuid(eventA)} and user_id=${uuid(c.id)};`);
      assert.deepEqual((await c.client.from("events").select("id")).data,[{id:eventA}]);
      assert.equal((await c.client.from("event_members").select("id,user_id")).data.length,1);
      assert.equal((await a.client.from("event_members").select("id").eq("event_id",eventA)).data.length,3);
      assert.deepEqual((await c.client.from("events").select("id").eq("id",randomUUID())).data,[]);
    });
    await t.test("column ACLs protect notes/creation metadata; only the active owner gets admin roster",async()=>{
      for(const client of [a.client,c.client]){
        assert.equal((await client.from("event_members").select("removal_reason")).error?.code,"42501");
        assert.equal((await client.from("events").select("*")).error?.code,"42501");
      }
      const roster=await a.client.rpc("event_members_for_organiser",{p_event_id:eventA});assert.ok(!roster.error);assert.equal(roster.data.length,3);
      assert.ok(roster.data.some(member=>member.removal_reason==="Fictional administrative note"));
      for(const client of [b.client,c.client])assert.equal((await client.rpc("event_members_for_organiser",{p_event_id:eventA})).error?.code,"42501");
      assert.equal((await a.client.rpc("event_members_for_organiser",{p_event_id:eventB})).error?.code,"42501");
      assert.ok((await a.client.rpc("event_is_readable",{target:eventA})).error,"private helpers are not public RPCs");
    });
    await t.test("no raw client writes, lifecycle promotion, upserts, anonymous access or service writes",async()=>{
      for(const client of [a.client,c.client]){
        const denied=[
          await client.from("events").update({organiser_id:b.id}).eq("id",eventA),
          await client.from("events").update({status:"draw_completed",version:8}).eq("id",eventA),
          await client.from("events").update({created_at:new Date().toISOString(),identity_revealed_at:new Date().toISOString()}).eq("id",eventA),
          await client.from("events").insert({organiser_id:a.id}),await client.from("events").delete().eq("id",eventA),
          await client.from("events").upsert({id:eventA,name:"Forbidden"}),
          await client.from("event_members").update({is_organiser:true,approval_status:"approved"}).eq("user_id",c.id),
          await client.from("event_members").insert({event_id:eventA,user_id:c.id}),
          await client.from("event_members").delete().eq("event_id",eventA),
          await client.from("event_members").upsert({event_id:eventA,user_id:c.id}),
        ];for(const result of denied)assert.equal(result.error?.code,"42501");
      }
      for(const table of ["events","event_members"]){assert.equal((await anon.from(table).select("id")).error?.code,"42501");assert.equal((await admin.from(table).delete().eq(table==="events"?"id":"event_id",eventA)).error?.code,"42501");}
      for(const client of [anon,admin])assert.equal((await client.rpc("create_draft_event",{p_creation_key:randomUUID(),p_config:{}})).error?.code,"42501");
    });
    await t.test("suspended/deletion-pending owners and participants lose reads and all creation",async()=>{
      for(const user of [a,c]){
        for(const state of ["suspended","deletion_pending"]){
          assert.ok(!(await admin.from("profiles").update({account_status:state}).eq("id",user.id)).error);
          for(const table of ["events","event_members"])assert.deepEqual((await user.client.from(table).select("id")).data,[]);
          assert.equal((await user.client.rpc("create_draft_event",{p_creation_key:randomUUID(),p_config:{}})).error?.code,"42501");
          assert.equal((await user.client.rpc("event_members_for_organiser",{p_event_id:eventA})).error?.code,"42501");
        }
        assert.ok(!(await admin.from("profiles").update({account_status:"active"}).eq("id",user.id)).error);
      }
    });
    await t.test("Auth deletion cannot destroy owner or participant shared records",async()=>{
      for(const user of [a,c]){
        const removed=await admin.auth.admin.deleteUser(user.id);assert.ok(removed.error,"deletion is restricted by shared references");
        assert.ok((await admin.auth.admin.getUserById(user.id)).data.user,"Auth identity retained atomically");
      }
      assert.equal((await admin.from("events").select("id").eq("id",eventA)).data.length,1);
      assert.equal((await admin.from("event_members").select("id").eq("event_id",eventA)).data.length,3);
    });
  }finally{
    // Only events belonging to Auth IDs created by this run. No retention rule
    // or RLS is disabled; owner SQL explicitly removes synthetic event fixtures
    // before Auth deletion. Event deletion cascades ONLY those fixture rosters.
    if(users.length)sql(`delete from public.events where organiser_id in (${users.map(user=>uuid(user.id)).join(",")});`);
    for(const user of users){const removed=await admin.auth.admin.deleteUser(user.id);assert.ok(!removed.error,"owned Auth fixture cleanup succeeded");}
  }
});
