import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {localAuth} from "../support/local-auth.mjs";
const literal=id=>{assert.match(id,/^[a-f0-9-]{36}$/);return `'${id}'`;};
function sql(input){const r=spawnSync("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{input,encoding:"utf8",windowsHide:true});if(r.status!==0)throw new Error("Scoped invitation fixture SQL failed; sensitive details withheld");return r.stdout.trim();}
const general={invitation_type:"general",expiry_days:30,delivery_channel:"copy"};
const individual={invitation_type:"individual",invitee_email:"fictional+gift@example.test",expiry_days:7,delivery_channel:"manual_email"};
const hash=token=>createHash("sha256").update(token).digest("hex");
test("real local JWTs enforce invitation isolation, history, quotas and safe retries",async t=>{
  const fixture=localAuth(),users=[],owned=[];let event,first;
  try{
    for(let n=0;n<4;n++){
      const email=fixture.email(),password=`${randomUUID()}-Aa1!`,created=await fixture.admin.auth.admin.createUser({email,password,email_confirm:true});
      assert.ok(!created.error&&created.data.user,"fictional identity created");const client=fixture.publicClient();users.push({id:created.data.user.id,client});
      assert.ok(!(await client.auth.signInWithPassword({email,password})).error,"genuine Auth JWT obtained");
    }
    const [a,b,c]=users;
    async function make(publish=true,config={}){
      const created=await a.client.rpc("create_draft_event",{p_creation_key:randomUUID(),p_config:{name:"Fictional invitation exchange",theme:"christmas",description:"Participant-facing fictional description",timezone:"Africa/Lagos",exchange_type:"physical",location:"Confidential fictional venue",instructions:"Confidential fixture instructions",budget_type:"range",budget_min:0,budget_max:1000.01,currency:"NGN",...config}});
      assert.ok(!created.error,"draft created");owned.push(created.data[0].event_id);
      const id=created.data[0].event_id;
      if(publish){const p=await a.client.rpc("publish_draft_event",{p_event_id:id,p_expected_version:1});assert.ok(!p.error,"published genuinely");return p.data;}
      return {id,version:1};
    }
    const issue=(e=event,config=individual,key=randomUUID(),client=a.client,extra={})=>client.rpc("issue_event_invitation",{p_event_id:e.id,p_expected_version:e.version,p_request_id:key,p_config:config,...extra});
    const preview=token=>fixture.publicClient().rpc("preview_invitation",{p_token_hash:hash(token)});
    const list=(client=a.client,e=event)=>client.rpc("event_invitations",{p_event_id:e.id});
    const rotate=(i,key=randomUUID(),e=event,days=7,client=a.client)=>issue(e,{expiry_days:days},key,client,{p_replaces_id:i.id,p_invitation_version:i.version});
    const revoke=(i,client=a.client)=>client.rpc("revoke_event_invitation",{p_invitation_id:i.id,p_expected_version:i.version});
    const manage=(e,action)=>a.client.rpc("manage_event_registration",{p_event_id:e.id,p_expected_version:e.version,p_action:action,...(action==="cancel" ? {p_reason:"Fictional cancellation"} : {})});
    event=await make();
    await t.test("issuance uses 256-bit secrets, hash-only rows and no membership/capacity mutation",async()=>{
      const r=await issue(event,general);assert.ok(!r.error,"general invitation issued");first=r.data;
      assert.ok(/^[A-Za-z0-9_-]{43}$/.test(first.token),"canonical 256-bit secret");
      const digest=hash(first.token);assert.ok(/^[a-f0-9]{64}$/.test(digest));
      assert.equal(sql(`select count(*) from public.invitations where id=${literal(first.invitation.id)} and encode(token_hash,'hex')='${digest}';`),"1","actual digest stored, not token");
      assert.equal(sql(`select count(*) from public.event_members where event_id=${literal(event.id)};`),"1");
      const view=await a.client.rpc("event_workspace",{p_event_id:event.id});assert.equal(view.data[0].occupied_places,0);assert.equal(view.data[0].version,event.version);
      for(const field of ["token","token_hash","request_hash","created_by","claimed_by"])assert.ok(!(field in (await list()).data[0]),"management omits secrets and identities");
    });
    await t.test("same-request concurrency and lost responses create one record, with no reconstructed secret",async()=>{
      const key=randomUUID(),before=(await list()).data.length,result=await Promise.all([issue(event,individual,key),issue(event,individual,key),issue(event,individual,key)]);
      assert.ok(result.every(r=>!r.error));assert.equal(result.filter(r=>!!r.data.token).length,1);assert.equal(new Set(result.map(r=>r.data.invitation.id)).size,1);assert.equal((await list()).data.length,before+1);
      const retry=await issue({...event,version:1},individual,key);assert.ok(!retry.error);assert.equal(retry.data.token,null);assert.equal(retry.data.replayed,true);
      assert.equal((await issue(event,{...individual,expiry_days:30},key)).error?.code,"40001");
      assert.equal((await a.client.rpc("event_invitations",{p_event_id:event.id,p_request_id:key})).data.length,1,"reload can recover metadata by request identifier");
    });
    await t.test("direct JWT calls reject invalid type/contact/expiry and protected inputs",async()=>{
      for(const config of [{invitation_type:"individual"},{...individual,invitee_phone:"+12025550123"},{...individual,invitee_email:"invalid"},{invitation_type:"individual",invitee_phone:"2025550123"},{...individual,expiry_days:91},{...individual,expiry_days:0},{...individual,expiry_days:1.5},{...individual,created_by:b.id},{...individual,token_hash:"forged"},{...individual,status:"claimed"},{...individual,invitee_name:"x".repeat(201)}])assert.equal((await issue(event,config)).error?.code,"22023");
      assert.equal((await issue({...event,version:1})).error?.code,"40001");
      const phone=await issue(event,{invitation_type:"individual",invitee_phone:"+12025550123",delivery_channel:"manual_whatsapp"});assert.ok(!phone.error);assert.equal(phone.data.invitation.invitee_phone,"+12025550123");
    });
    await t.test("anonymous, unrelated and participant requests cannot enumerate or mutate contacts",async()=>{
      sql(`insert into public.event_members(event_id,user_id,display_name) values(${literal(event.id)},${literal(c.id)},'Fictional participant');`);
      for(const client of [fixture.publicClient(),fixture.admin,a.client,b.client,c.client])for(const operation of [()=>client.from("invitations").select("*"),()=>client.from("invitations").insert({event_id:event.id,created_by:a.id,invitation_type:"general"}),()=>client.from("invitations").update({status:"revoked"}).eq("id",first.invitation.id)])assert.equal((await operation()).error?.code,"42501");
      for(const client of [b.client,c.client]){assert.equal((await list(client)).error?.code,"P0002");assert.equal((await issue(event,individual,randomUUID(),client)).error?.code,"P0002");assert.equal((await revoke(first.invitation,client)).error?.code,"P0002");assert.equal((await rotate(first.invitation,randomUUID(),event,7,client)).error?.code,"P0002");}
      for(const client of [fixture.publicClient(),fixture.admin]){assert.equal((await list(client)).error?.code,"42501");assert.equal((await issue(event,individual,randomUUID(),client)).error?.code,"42501");assert.equal((await revoke(first.invitation,client)).error?.code,"42501");}
    });
    await t.test("suspended and deletion-pending accounts lose invitation management",async()=>{
      for(const state of ["suspended","deletion_pending"]){sql(`update public.profiles set account_status='${state}' where id=${literal(a.id)};`);
        assert.equal((await list()).error?.code,"42501");assert.equal((await issue()).error?.code,"42501");assert.equal((await revoke(first.invitation)).error?.code,"42501");assert.equal((await rotate(first.invitation)).error?.code,"42501");}
      sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);
    });
    await t.test("public preview uses an exact field allowlist with no target or private event information",async()=>{
      const r=await issue();assert.ok(!r.error);const p=await preview(r.data.token);assert.ok(!p.error);assert.equal(p.data.state,"valid");
      assert.deepEqual(Object.keys(p.data.event).sort(),["name","theme","description","exchange_date","exchange_time","exchange_at","timezone","budget_type","budget_min","budget_max","currency","registration_mode","registration_deadline"].sort());
      assert.equal(p.data.event.budget_max,"1000.01");
      for(const value of [a.id,c.id,"fictional+gift@example.test","Confidential fictional venue","Confidential fixture instructions",hash(r.data.token)])assert.ok(!JSON.stringify(p.data).includes(value),"no confidential value in public projection");
      assert.equal((await fixture.publicClient().rpc("preview_invitation",{p_token_hash:"invalid"})).data.state,"invalid");assert.equal((await fixture.publicClient().rpc("preview_invitation",{p_token_hash:"0".repeat(64)})).data.state,"invalid");
    });
    await t.test("concurrent general creation has one winner; expiry reconciliation frees its slot",async()=>{
      const e=await make(),result=await Promise.all([issue(e,general),issue(e,general)]);assert.equal(result.filter(r=>!r.error).length,1);assert.equal(result.find(r=>r.error).error.code,"55000");
      const old=result.find(r=>!r.error).data;
      sql(`update public.invitations set created_at=clock_timestamp()-interval '31 days',expires_at=clock_timestamp()-interval '1 day' where id=${literal(old.invitation.id)};`);
      assert.equal((await preview(old.token)).data.state,"expired");const next=await issue(e,general);assert.ok(!next.error);assert.equal((await list(a.client,e)).data.find(i=>i.id===old.invitation.id).status,"expired");
    });
    await t.test("revocation repeats safely and explicit regeneration permanently revokes its predecessor",async()=>{
      const i=first.invitation,revoked=await Promise.all([revoke(i),revoke(i)]);assert.ok(revoked.every(r=>!r.error));assert.equal(revoked[0].data.version,2);assert.equal(revoked[0].data.revoked_at,revoked[1].data.revoked_at);
      assert.equal((await preview(first.token)).data.state,"revoked");const rotated=await rotate(revoked[0].data);assert.ok(!rotated.error);assert.equal(rotated.data.invitation.replaces_invitation_id,i.id);assert.equal((await preview(rotated.data.token)).data.state,"valid");assert.equal((await preview(first.token)).data.state,"revoked");
      assert.equal(sql(`select count(*) from public.event_members where event_id=${literal(event.id)};`),"2","no membership changes");
    });
    await t.test("concurrent replacement cannot fork, and same-request retries never rotate twice",async()=>{
      const original=await issue();assert.ok(!original.error);const key=randomUUID(),same=await Promise.all([rotate(original.data.invitation,key),rotate(original.data.invitation,key)]);assert.ok(same.every(r=>!r.error));assert.equal(same.filter(r=>!!r.data.token).length,1);assert.equal(new Set(same.map(r=>r.data.invitation.id)).size,1);assert.equal((await preview(original.data.token)).data.state,"revoked");
      const next=same[0].data.invitation,race=await Promise.all([rotate(next),rotate(next)]);assert.equal(race.filter(r=>!r.error).length,1);assert.equal(race.find(r=>r.error).error.code,"55000");
      assert.equal((await rotate(original.data.invitation,key)).data.token,null);assert.equal((await rotate(original.data.invitation)).error?.code,"55000");
      const mixed=await issue(),conflicting=await Promise.all([rotate(mixed.data.invitation),revoke(mixed.data.invitation)]);assert.ok(conflicting.some(r=>!r.error));assert.ok(conflicting.every(r=>!r.error||r.error.code==="40001"));assert.equal((await preview(mixed.data.token)).data.state,"revoked","mixed operations never leave the predecessor usable");
    });
    await t.test("effective registration, cancellation and full capacity prevent issuance and previews",async()=>{
      const draft=await make(false);assert.equal((await issue(draft)).error?.code,"55000");
      const e=await make(),link=await issue(e,general);assert.ok(!link.error);let changed=await manage(e,"close");assert.ok(!changed.error);e.version=changed.data.version;
      assert.equal((await preview(link.data.token)).data.state,"unavailable");assert.equal((await issue(e)).error?.code,"55000");assert.equal((await rotate(link.data.invitation,randomUUID(),e)).error?.code,"55000");
      changed=await manage(e,"reopen");assert.ok(!changed.error);e.version=changed.data.version;assert.equal((await preview(link.data.token)).data.state,"valid");assert.equal((await list(a.client,e)).data[0].expires_at,link.data.invitation.expires_at);
      changed=await manage(e,"cancel");assert.ok(!changed.error);e.version=changed.data.version;assert.equal((await preview(link.data.token)).data.state,"unavailable");assert.equal((await issue(e)).error?.code,"55000");assert.ok(!(await revoke(link.data.invitation)).error,"revocation remains available after cancellation");
      const full=await make(true,{organiser_participates:true,participant_limit:3});sql(`insert into public.event_members(event_id,user_id) values(${literal(full.id)},${literal(b.id)}),(${literal(full.id)},${literal(c.id)});`);assert.equal((await issue(full)).error?.code,"55000");
      const past=await make();const valid=await issue(past);sql(`update public.events set registration_deadline=clock_timestamp()-interval '1 second' where id=${literal(past.id)};`);assert.equal((await issue(past)).error?.code,"55000");assert.equal((await preview(valid.data.token)).data.state,"unavailable");
      for(const status of ["draw_completed","exchange_in_progress","completed","archived"]){sql(`update public.events set status='${status}',archived_at=${status==="archived" ? "clock_timestamp()" : "null"} where id=${literal(past.id)};`);assert.equal((await issue(past)).error?.code,"55000");}
    });
    await t.test("authoritative expiry caps at the deadline and is never extended by reopening",async()=>{
      const deadline=new Date(Date.now()+3600000).toISOString(),e=await make(true,{registration_deadline:deadline});const r=await issue(e,{...individual,expiry_days:90});assert.ok(!r.error);assert.equal(Date.parse(r.data.invitation.expires_at),Date.parse(deadline));
      let result=await manage(e,"close");e.version=result.data.version;result=await manage(e,"reopen");e.version=result.data.version;assert.equal((await list(a.client,e)).data[0].expires_at,r.data.invitation.expires_at);
    });
    await t.test("200 active individual quota is serialised; revocation/expiry and rotation free or reuse slots",async()=>{
      const e=await make();sql(`insert into public.invitations(event_id,created_by,invitation_type,invitee_email,token_hash,expires_at,request_id,request_hash)
        select ${literal(e.id)},${literal(a.id)},'individual','fictional-'||n||'@example.test',extensions.gen_random_bytes(32),clock_timestamp()+interval '1 day',gen_random_uuid(),extensions.gen_random_bytes(32) from generate_series(1,199) n;`);
      const race=await Promise.all([issue(e),issue(e)]);assert.equal(race.filter(r=>!r.error).length,1);assert.equal(race.find(r=>r.error).error.code,"55000");
      let records=(await list(a.client,e)).data;assert.equal(records.length,200);const i=records[0];assert.ok(!(await rotate(i,randomUUID(),e)).error,"rotation reuses its active slot");
      records=(await list(a.client,e)).data;const active=records.find(i=>i.status==="active");assert.ok(!(await revoke(active)).error);assert.ok(!(await issue(e)).error,"revoked records do not strand quota");
      const expiring=(await list(a.client,e)).data.find(i=>i.status==="active");sql(`update public.invitations set created_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 day' where id=${literal(expiring.id)};`);assert.ok(!(await issue(e)).error,"expired records do not strand quota");
      const before=(await list(a.client,e)).data.length;assert.equal((await rotate(expiring,randomUUID(),e)).error?.code,"55000");assert.equal((await list(a.client,e)).data.length,before);assert.equal(sql(`select status from public.invitations where id=${literal(expiring.id)};`),"active","failed replacement rolls back predecessor revocation");
      assert.equal(sql(`select count(*) from public.event_members where event_id=${literal(e.id)};`),"1");
    });
    await t.test("future claimed/declined individual records cannot be reopened by rotation or revocation",async()=>{
      for(const state of ["claimed","declined"]){const r=await issue();assert.ok(!r.error);const i=r.data.invitation;
        sql(`update public.invitations set status='${state}'${state==="claimed" ? `,claimed_by=${literal(b.id)},claimed_at=clock_timestamp()` : ""} where id=${literal(i.id)};`);
        assert.equal((await rotate(i)).error?.code,"55000");assert.equal((await revoke(i)).error?.code,"55000");assert.equal((await preview(r.data.token)).data.state,"unavailable");}
    });
  }finally{
    if(owned.length)sql(`delete from public.events where id in (${owned.map(literal).join(",")});`);
    await fixture.cleanup();
  }
});
