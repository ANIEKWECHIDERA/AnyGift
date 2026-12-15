import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {messagingFixture,cleanupDraws} from "../support/messaging-fixture.mjs";
import {heldDrawSql} from "../support/draw-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
async function providerWait(pid){
 for(let i=0;i<60;i++){const count=Number(sql("with recursive blocked(pid) as(select pid from pg_stat_activity where "+pid+"=any(pg_blocking_pids(pid)) union select a.pid from pg_stat_activity a join blocked b on b.pid=any(pg_blocking_pids(a.pid))) select count(distinct pid) from blocked;"));if(count>=2)return;await new Promise(r=>setTimeout(r,20));}
 assert.fail("Actual provider and messaging backends must both be observed waiting");
}
const installFault=(x,table,deferred=false)=>{
 assert.ok(x.f.owned.includes(x.e.id));const name=table==="messages"?"task61_message_fault":"task61_report_fault";
 const condition=table==="messages"?"exists(select 1 from private.conversations c where c.id=new.conversation_id and c.event_id="+literal(x.e.id)+")":"new.event_id="+literal(x.e.id);
 sql("create function private."+name+"() returns trigger language plpgsql set search_path='' as $$begin if "+condition+" then raise exception using errcode='23514',message='Scoped fictional messaging failure';end if;return new;end$$;"+
  "revoke all on function private."+name+"() from public,anon,authenticated,service_role,authenticator,supabase_auth_admin;"+
  "create "+(deferred?"constraint ":"")+"trigger "+name+" "+(deferred?"after":"before")+" insert on private."+table+(deferred?" deferrable initially deferred":"")+" for each row execute function private."+name+"();");
 return ()=>sql("drop trigger "+name+" on private."+table+";drop function private."+name+"();");
};
test("messaging rollback, real lock waits and current provider eligibility",async t=>{
 await t.test("first insertion failure and deferred commit failure return no message or consumed position",async()=>{
  const x=await messagingFixture();let remove;try{const a=x.participants[0],request=randomUUID();
   remove=installFault(x,"messages");const failed=await x.first(a,"incoming","Retry safely",request);assert.ok(failed.error);assert.equal(failed.data,null);
   assert.equal(sql("select count(*) from private.conversations where event_id="+literal(x.e.id)+";"),"0");remove();remove=null;
   const first=x.f.ok(await x.first(a,"incoming","Retry safely",request));assert.equal(first.message.position,"1");
   remove=installFault(x,"messages",true);const next=randomUUID(),failedCommit=await x.send(a,first.conversation_id,"Deferred retry",next);
   assert.ok(failedCommit.error);assert.equal(failedCommit.data,null);assert.equal(sql("select last_position from private.conversations where id="+literal(first.conversation_id)+";"),"1");
   remove();remove=null;assert.equal(x.f.ok(await x.send(a,first.conversation_id,"Deferred retry",next)).message.position,"2");
  }finally{if(remove)remove();await cleanupDraws(x.f);}
 });
 await t.test("report insertion failure rolls back evidence and a real retry submits once",async()=>{
  const x=await messagingFixture();let remove;try{const a=x.participants[0],b=x.peer(a,"incoming");await x.reveal(b);
   const first=x.f.ok(await x.first(a,"incoming","Reportable"));remove=installFault(x,"abuse_reports");
   const failed=await x.report(b,first.message.id);assert.ok(failed.error);assert.equal(failed.data,null);assert.equal(sql("select count(*) from private.abuse_reports where event_id="+literal(x.e.id)+";"),"0");
   remove();remove=null;assert.equal(x.f.ok(await x.report(b,first.message.id)).submitted,true);
   assert.equal(sql("select count(*) from private.abuse_reports where event_id="+literal(x.e.id)+";"),"1");
  }finally{if(remove)remove();await cleanupDraws(x.f);}
 });
 await t.test("an observed real database read timeout returns no history and retry recovers",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],first=x.f.ok(await x.first(a,"incoming","Read recovery"));
   const rs=await heldDrawSql("lock table private.messages in access exclusive mode;",[()=>x.history(a,first.conversation_id)],{beforeRelease:async()=>{await new Promise(r=>setTimeout(r,3300));}});
   assert.equal(rs[0].error?.code,"55P03");assert.equal(rs[0].data,null);assert.equal(x.f.ok(await x.history(a,first.conversation_id)).messages.length,1);
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("actor suspension winning a real profile wait prevents persistence",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],s=await x.scope(a);
   const rs=await heldDrawSql("update public.profiles set account_status='suspended' where id="+literal(a.id)+";",[()=>x.first(a,"incoming","Must not persist",randomUUID(),s)]);
   assert.equal(rs[0].error?.code,"42501");assert.equal(rs[0].data,null);assert.equal(sql("select count(*) from private.conversations where event_id="+literal(x.e.id)+";"),"0");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("retrieval waiting on counterparty eligibility returns no retained content after restriction",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],b=x.peer(a,"incoming"),first=x.f.ok(await x.first(a,"incoming","Retained secret"));
   const rs=await heldDrawSql("update public.profiles set account_status='deletion_pending' where id="+literal(b.id)+";",[()=>x.history(a,first.conversation_id)]);
   assert.equal(rs[0].error?.code,"P6101");assert.equal(rs[0].data,null);assert.equal(sql("select count(*) from private.messages where conversation_id="+literal(first.conversation_id)+";"),"1");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("event authority change winning an observed wait prevents first send and initialization",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],s=await x.scope(a);
   const rs=await heldDrawSql("set local anygift.assignment_maintenance='on';update public.events set status='archived',archived_at=clock_timestamp() where id="+literal(x.e.id)+";",[()=>x.first(a,"incoming","Must not persist",randomUUID(),s)]);
   assert.equal(rs[0].error?.code,"P6101");assert.equal(rs[0].data,null);assert.equal(sql("select count(*) from private.conversations where event_id="+literal(x.e.id)+";"),"0");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("send holding identity/session locks commits before actual provider logout",async()=>{
  const x=await messagingFixture();let logout;try{const a=x.participants[0],first=x.f.ok(await x.first(a,"incoming","First")),s=await x.scope(a);
   const rs=await heldDrawSql("select id from private.conversations where id="+literal(first.conversation_id)+" for update;",[()=>x.send(a,first.conversation_id,"Before logout",randomUUID(),s)],
    {beforeRelease:async({pid})=>{logout=a.client.auth.signOut({scope:"local"});await providerWait(pid);}});
   x.f.ok(rs[0]);assert.ok(!(await logout).error);assert.equal(sql("select last_position from private.conversations where id="+literal(first.conversation_id)+";"),"2");
  }finally{if(logout)await logout.catch(()=>{});await cleanupDraws(x.f);}
 });
 await t.test("actual provider logout queued first prevents a still-issued JWT from sending",async()=>{
  const x=await messagingFixture();let sending;try{const a=x.participants[0],first=x.f.ok(await x.first(a,"incoming","First")),s=await x.scope(a),session=(await a.client.auth.getSession()).data.session,old=x.f.auth.publicClient();
   assert.ok(!(await old.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token})).error);
   const sid=JSON.parse(Buffer.from(session.access_token.split(".")[1],"base64url").toString()).session_id;
   const rs=await heldDrawSql("select id from auth.sessions where id="+literal(sid)+" for update;",[()=>a.client.auth.signOut({scope:"local"})],
    {beforeRelease:async({pid})=>{sending=Promise.resolve(x.send({client:old},first.conversation_id,"After logout",randomUUID(),s));await providerWait(pid);}});
   assert.ok(!rs[0].error);const result=await sending;assert.equal(result.error?.code,"42501");assert.equal(result.data,null);
   assert.equal(sql("select last_position from private.conversations where id="+literal(first.conversation_id)+";"),"1");
  }finally{if(sending)await sending.catch(()=>{});await cleanupDraws(x.f);}
 });
 await t.test("session lifetime elapsing while queued rolls back allocation and message",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],first=x.f.ok(await x.first(a,"incoming","First")),s=await x.scope(a),session=(await a.client.auth.getSession()).data.session;
   const sid=JSON.parse(Buffer.from(session.access_token.split(".")[1],"base64url").toString()).session_id;
   sql("update auth.sessions set not_after=clock_timestamp()+interval '2 seconds' where id="+literal(sid)+";");
   const rs=await heldDrawSql("select id from private.conversations where id="+literal(first.conversation_id)+" for update;",[()=>x.send(a,first.conversation_id,"Expired while queued",randomUUID(),s)],
    {beforeRelease:async()=>{await new Promise(r=>setTimeout(r,2100));}});
   assert.equal(rs[0].error?.code,"42501");assert.equal(rs[0].data,null);assert.equal(sql("select last_position from private.conversations where id="+literal(first.conversation_id)+";"),"1");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("real provider ban and verification removal deny ordinary signed JWTs",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],first=x.f.ok(await x.first(a,"incoming","First")),s=await x.scope(a);
   assert.ok(!(await x.f.auth.admin.auth.admin.updateUserById(a.id,{ban_duration:"1h"})).error);
   assert.equal((await x.history(a,first.conversation_id,{},s)).error?.code,"42501");
   assert.ok(!(await x.f.auth.admin.auth.admin.updateUserById(a.id,{ban_duration:"none"})).error);
   sql("update auth.users set email_confirmed_at=null where id="+literal(a.id)+";");
   assert.equal((await x.send(a,first.conversation_id,"Unverified",randomUUID(),s)).error?.code,"42501");
  }finally{await cleanupDraws(x.f);}
 });
});
