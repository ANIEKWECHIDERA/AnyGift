import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {messagingFixture,messagingEvent,cleanupDraws} from "../support/messaging-fixture.mjs";
import {historicalMessages} from "../support/messaging-history.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
import {start,verify,disclose} from "../support/disclosure-fixture.mjs";
test("bounded histories, lifecycle and organiser confidentiality",async t=>{
 await t.test("recent, older and newer cursor pages are stable, bounded and position-ordered",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],first=x.f.ok(await x.first(a,"incoming","First")),c=first.conversation_id;
   historicalMessages(x,c,63);const initial=x.f.ok(await x.history(a,c));assert.equal(initial.messages.length,30);
   assert.equal(initial.messages[0].position,"35");assert.equal(initial.messages.at(-1).position,"64");assert.equal(initial.next_cursor,"35");assert.equal(initial.has_more,true);
   const older=x.f.ok(await x.history(a,c,{p_before:initial.next_cursor}));assert.equal(older.messages[0].position,"5");assert.equal(older.messages.at(-1).position,"34");assert.equal(older.next_cursor,"5");
   const oldest=x.f.ok(await x.history(a,c,{p_before:older.next_cursor}));assert.deepEqual(oldest.messages.map(m=>m.position),["1","2","3","4"]);assert.equal(oldest.has_more,false);
   const newer=x.f.ok(await x.history(a,c,{p_after:"0",p_limit:50}));assert.equal(newer.messages.length,50);assert.equal(newer.next_cursor,"50");
   const rest=x.f.ok(await x.history(a,c,{p_after:newer.next_cursor,p_limit:50}));assert.equal(rest.messages.length,14);assert.equal(rest.messages[0].position,"51");
   for(const page of [{p_before:"999"},{p_after:"-1"},{p_after:"1e3"},{p_before:"2",p_after:"1"},{p_limit:0},{p_limit:51},{p_limit:null}])assert.equal((await x.history(a,c,page)).error?.code,"22023");
   assert.equal(sql("select count(*) from private.conversation_reads where conversation_id="+literal(c)+";"),"0");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("an account's different-event relationship cannot read, report or acknowledge another thread",async()=>{
  const x=await messagingFixture();try{const y=await messagingEvent(x.f),a=x.participants[0],first=x.f.ok(await x.first(a,"incoming","Cross-event canary")),s=await y.scope(a);
   assert.equal((await x.history(a,first.conversation_id,{},s)).error?.code,"P0002");
   assert.equal((await x.ack(a,first.conversation_id,1,s)).error?.code,"P0002");
   assert.equal((await x.report(a,first.message.id,"harassment",null,s)).error?.code,"P0002");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("restricted and closed stored conversations cannot recover messages or resume sending",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],key=randomUUID(),first=x.f.ok(await x.first(a,"incoming","Stored message",key)),c=first.conversation_id;
   for(const status of ["restricted","closed"]){sql("update private.conversations set status='"+status+"' where id="+literal(c)+";");
    assert.equal((await x.history(a,c)).error?.code,"P6101");assert.equal((await x.first(a,"incoming","Stored message",key)).error?.code,"P6101");
    assert.equal(x.f.ok(await x.discover(a)).conversations.find(v=>v.perspective==="incoming").state,"unavailable");
   }
   assert.equal(sql("select count(*) from private.messages where conversation_id="+literal(c)+";"),"1");
   assert.equal(sql("select closed_at is not null from private.conversations where id="+literal(c)+";"),"t");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("trusted fictional lifecycle changes invalidate even a committed request recovery",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],key=randomUUID(),first=x.f.ok(await x.first(a,"incoming","Existing",key));
   sql("begin;set local anygift.assignment_maintenance='on';update public.events set status='archived',archived_at=clock_timestamp() where id="+literal(x.e.id)+";commit;");
   assert.equal((await x.send(a,first.conversation_id,"Existing",key)).error?.code,"P6101");
   assert.equal(sql("select count(*) from private.messages where conversation_id="+literal(first.conversation_id)+";"),"1");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("future changed-assignment compatibility never transfers old contents to a new relationship",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],old=x.f.ok(await x.first(a,"incoming","OLD_RELATIONSHIP_PRIVATE_CANARY")),oldScope=await x.scope(a),next=randomUUID(),e=literal(x.e.id),d=literal(next);
   // Physical compatibility fixture ONLY: reverse a valid three-cycle into a
   // complete successor. No repair endpoint, algorithm or app workflow exists.
   sql("begin;set local anygift.assignment_maintenance='on';select id from public.events where id="+e+" for update;"+
    "update private.draw_runs set status='superseded' where id=(select active_draw_id from public.events where id="+e+");"+
    "insert into private.draw_runs(id,event_id,version_number,draw_type,previous_draw_id,participant_count,algorithm_version,initiated_by,reason) "+
    "select "+d+",id,2,'repair',active_draw_id,3,'fictional-compatibility-only',organiser_id,'Fictional storage compatibility test' from public.events where id="+e+";"+
    "insert into private.draw_members(draw_id,event_id,member_id,gifting_epoch) select "+d+",event_id,member_id,gifting_epoch from private.draw_members where draw_id=(select active_draw_id from public.events where id="+e+");"+
    "insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) select event_id,"+d+",recipient_member_id,giver_member_id from private.assignments where draw_id=(select active_draw_id from public.events where id="+e+");"+
    "update public.events set active_draw_id="+d+",version=version+1 where id="+e+";commit;");
   const current=await x.scope(a);assert.notEqual(current.draw_context,oldScope.draw_context);
   assert.equal((await x.history(a,old.conversation_id,{},current)).error?.code,"P0002");
   assert.ok((await x.history(a,old.conversation_id,{},oldScope)).error);
   const incoming=x.f.ok(await x.discover(a)).conversations.find(v=>v.perspective==="incoming");assert.equal(incoming.state,"not_started");assert.equal(incoming.unread_count,0);
   const fresh=x.f.ok(await x.first(a,"incoming","NEW_RELATIONSHIP_ONLY"));assert.notEqual(fresh.conversation_id,old.conversation_id);
   const body=JSON.stringify(x.f.ok(await x.history(a,fresh.conversation_id)));assert.ok(!body.includes("OLD_RELATIONSHIP_PRIVATE_CANARY"));
   assert.equal(sql("select count(*) from private.messages where conversation_id="+literal(old.conversation_id)+";"),"1");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("genuine reauthenticated administrative mapping disclosure grants no organiser chat authority",async()=>{
  for(const participating of [false,true]){const x=await messagingFixture({participating});try{
   let receiver;
   if(participating){const ownerMember=(await x.scope(x.f.owner)).member_id;
    const recipient=sql("select r.user_id from private.assignments a join public.event_members r on r.id=a.recipient_member_id where a.event_id="+literal(x.e.id)+" and "+literal(ownerMember)+" not in(a.giver_member_id,a.recipient_member_id);");
    receiver=x.participants.find(u=>u.id===recipient);
   }else receiver=x.participants[0];
   const first=x.f.ok(await x.first(receiver,"incoming","PRIVATE_CHAT_NOT_GRANTED_BY_ADMIN")),owner=x.f.owner,admin={f:x.f,e:x.e,owner};
   const authorization=await verify(admin,await start(admin));const mapping=x.f.ok(await disclose(admin,authorization));assert.equal(mapping.assignments.length,3);
   const s=participating?await x.scope(owner):await x.scope(receiver);
   assert.equal((await x.history(owner,first.conversation_id,{},s)).error?.code,"P0002");
   assert.equal((await x.send(owner,first.conversation_id,"Admin is not chat authority",randomUUID(),s)).error?.code,"P0002");
   if(participating){const own=x.f.ok(await x.discover(owner));assert.equal(own.conversations.length,2);
    assert.equal(own.conversations.find(v=>v.perspective==="outgoing").state,"reveal_required");
    assert.equal(sql("select count(*) from private.assignments where event_id="+literal(x.e.id)+" and revealed_at is not null;"),"0");}
  }finally{await cleanupDraws(x.f);}}
 });
});
