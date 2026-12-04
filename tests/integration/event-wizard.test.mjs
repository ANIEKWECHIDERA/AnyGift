import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { localAuth } from "../support/local-auth.mjs";
const literal = id => { assert.match(id,/^[a-f0-9-]{36}$/);return `'${id}'`; };
function sql(input) {
  const result=spawnSync("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{input,encoding:"utf8",windowsHide:true});
  if(result.status!==0)throw new Error("Scoped wizard fixture SQL failed (details withheld)");
  return result.stdout.trim();
}
test("genuine local JWTs enforce event wizard transactions and isolation",async t=>{
  const fixture=localAuth(), users=[];let id,version;
  try {
    for(let i=0;i<4;i++){
      const email=fixture.email(),password=`${randomUUID()}-Aa1!`;
      const created=await fixture.admin.auth.admin.createUser({email,password,email_confirm:true});
      assert.ok(!created.error&&created.data.user,"fictional Auth account created");
      const client=fixture.publicClient();users.push({id:created.data.user.id,client});
      const login=await client.auth.signInWithPassword({email,password});assert.ok(!login.error,"genuine test-only Auth session acquired");
    }
    const [a,b]=users,anon=fixture.publicClient();
    const read=async()=>{const result=await a.client.rpc("owned_event_summaries",{p_event_id:id});assert.ok(!result.error);return result.data[0];};
    const update=patch=>a.client.rpc("update_draft_event",{p_event_id:id,p_expected_version:version,p_patch:patch});
    const publish=()=>a.client.rpc("publish_draft_event",{p_event_id:id,p_expected_version:version});
    await t.test("double create and lost-response retries reuse one atomic draft and membership",async()=>{
      const key=randomUUID(),results=await Promise.all(Array.from({length:6},()=>a.client.rpc("create_draft_event",{p_creation_key:key,p_config:{}})));
      assert.ok(results.every(r=>!r.error));assert.equal(new Set(results.map(r=>r.data[0].event_id)).size,1);
      id=results[0].data[0].event_id;version=1;
      assert.equal((await fixture.admin.from("events").select("id").eq("organiser_id",a.id)).data.length,1);
      assert.equal((await fixture.admin.from("event_members").select("id").eq("event_id",id)).data.length,1);
      const result=await update({name:"Fictional \u674e gift exchange",description:"\u041f\u043e\u0434\u0430\u0440\u043a\u0438",theme:"christmas",timezone:"Africa/Lagos",exchange_type:"virtual",organiser_participates:true,participant_limit:3});
      assert.ok(!result.error);version=result.data.version;
      assert.equal((await fixture.admin.from("event_members").select("is_participant").eq("event_id",id).single()).data.is_participant,true);
    });
    await t.test("all budget modes and approved international currencies preserve exact decimals",async()=>{
      for(const currency of ["NGN","USD","GBP","EUR"])for(const budget_type of ["fixed","range","maximum","none"]){
        const result=await update({budget_type,budget_min:budget_type==="range" ? "0.00" : null,budget_max:budget_type==="none" ? null : "999999999999.99",currency:budget_type==="none" ? null : currency});
        assert.ok(!result.error);version=result.data.version;
        assert.equal(result.data.budget_max,budget_type==="none" ? null : "999999999999.99");
      }
    });
    await t.test("crafted protected fields and invalid budgets/capacities fail without mutation",async()=>{
      const before=await read();
      for(const patch of [{id:randomUUID()},{organiser_id:b.id},{status:"registration_open"},{version:99},{created_at:new Date().toISOString()},{identity_revealed_at:null},{archived_at:null},{published_at:null},{is_participant:true},{participant_limit:2},{participant_limit:51},{budget_type:"fixed",budget_max:"0",currency:"USD"},{budget_type:"fixed",budget_max:"2.001",currency:"USD"},{budget_type:"range",budget_min:"3",budget_max:"2",currency:"GBP"}])assert.equal((await update(patch)).error?.code,"22023");
      assert.deepEqual(await read(),before);
    });
    await t.test("parallel edits have one winner and a stale writer cannot overwrite it",async()=>{
      const results=await Promise.all([update({name:"Concurrent save A"}),update({name:"Concurrent save B"})]);
      assert.equal(results.filter(r=>!r.error).length,1);assert.equal(results.find(r=>r.error).error.code,"40001");
      version=results.find(r=>!r.error).data.version;
      const noop=await update({});assert.ok(!noop.error);assert.equal(noop.data.version,version);
    });
    await t.test("calendar intent, midnight and timezone offsets survive real database round trips",async()=>{
      let result=await update({exchange_date:"2027-12-20",exchange_time:null,exchange_at:null});assert.ok(!result.error);version=result.data.version;assert.equal(result.data.exchange_at,null);
      result=await update({exchange_time:"00:00",exchange_at:"2027-12-19T23:00:00Z"});assert.ok(!result.error);version=result.data.version;assert.equal(result.data.exchange_time,"00:00:00");
      assert.equal((await update({exchange_at:"2027-12-20T00:00:00Z"})).error?.code,"22023");
      assert.equal((await update({registration_deadline:"2027-12-21T00:00:00Z"})).error?.code,"22023");
    });
    await t.test("other accounts and anonymous callers cannot read, change or publish this event",async()=>{
      assert.deepEqual((await b.client.rpc("owned_event_summaries",{p_event_id:id})).data,[]);
      for(const name of ["update_draft_event","publish_draft_event"]){
        const args={p_event_id:id,p_expected_version:version,...(name==="update_draft_event" ? {p_patch:{}} : {})};
        assert.equal((await b.client.rpc(name,args)).error?.code,"P0002");
        assert.equal((await anon.rpc(name,args)).error?.code,"42501");
        assert.equal((await fixture.admin.rpc(name,args)).error?.code,"42501");
      }
      assert.equal((await a.client.from("events").update({status:"registration_open"}).eq("id",id)).error?.code,"42501");
      assert.equal((await a.client.from("event_members").update({is_participant:false}).eq("event_id",id)).error?.code,"42501");
    });
    await t.test("suspended and deletion_pending users remain restricted through direct RPC",async()=>{
      for(const status of ["suspended","deletion_pending"]){
        sql(`update public.profiles set account_status='${status}' where id=${literal(a.id)};`);
        assert.equal((await update({name:"Forbidden change"})).error?.code,"42501");assert.equal((await publish()).error?.code,"42501");
        assert.equal((await a.client.rpc("create_draft_event",{p_creation_key:randomUUID()})).error?.code,"42501");
        assert.equal((await a.client.rpc("owned_event_summaries",{})).error?.code,"42501");
      }
      sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);
    });
    await t.test("expired deadline prevents publication and leaves the complete draft untouched",async()=>{
      const result=await update({registration_deadline:"2020-01-01T00:00:00Z"});assert.ok(!result.error);version=result.data.version;
      const before=await read();assert.equal((await publish()).error?.code,"22023");assert.deepEqual(await read(),before);
    });
    await t.test("organiser can stop participating atomically and publish without optional dates",async()=>{
      const result=await update({registration_deadline:null,exchange_date:null,exchange_time:null,exchange_at:null,organiser_participates:false,registration_mode:"approval_required",anonymous_chat_enabled:false,identity_reveal_enabled:true,instructions:"Fictional exchange instructions"});
      assert.ok(!result.error);version=result.data.version;
      assert.equal((await fixture.admin.from("event_members").select("is_participant").eq("event_id",id).single()).data.is_participant,false);
      sql(`insert into public.event_members(event_id,user_id) values ${users.slice(1).map(user=>`(${literal(id)},${literal(user.id)})`).join(",")};`);
      assert.equal((await update({organiser_participates:true})).error?.code,"23514","capacity prevents adding the organiser as a fourth participant");
      assert.equal((await read()).organiser_participates,false,"failed participation change rolls back both records");
      const results=await Promise.all([publish(),publish(),publish()]);assert.ok(results.every(r=>!r.error));
      assert.ok(results.every(r=>r.data.status==="registration_open"&&r.data.version===version+1));
      const stored=await read();assert.equal(stored.version,version+1);assert.ok(stored.published_at);assert.equal(stored.exchange_at,null);
      assert.equal((await update({name:"Published mutation"})).error?.code,"55000");
      assert.equal(sql(`select count(*) from public.event_members where event_id=${literal(id)};`),"4");
      assert.equal(sql("select count(*) from pg_tables where schemaname='public' and tablename in ('assignments','draw_runs','invitations');"),"0");
    });
  } finally {
    if(users.length)sql(`delete from public.events where organiser_id in (${users.map(u=>literal(u.id)).join(",")});`);
    await fixture.cleanup();
  }
});
