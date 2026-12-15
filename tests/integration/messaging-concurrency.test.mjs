import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {messagingFixture,messagingEvent,cleanupDraws} from "../support/messaging-fixture.mjs";
import {historicalMessages} from "../support/messaging-history.mjs";
import {heldDrawSql} from "../support/draw-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
test("messaging ordering, quota and read/report concurrency",async t=>{
 await t.test("independent first sends create one exact conversation and two dense positions",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],b=x.peer(a,"incoming");await x.reveal(b);
   const rs=await heldDrawSql("select id from public.events where id="+literal(x.e.id)+" for update;",[
    ()=>x.first(a,"incoming","First simultaneous message"),()=>x.first(b,"outgoing","Second simultaneous message")]);
   rs.forEach(x.f.ok);assert.equal(rs[0].data.conversation_id,rs[1].data.conversation_id);
   assert.deepEqual(rs.map(r=>r.data.message.position).sort(),["1","2"]);
   assert.equal(sql("select count(*) from private.conversations where event_id="+literal(x.e.id)+";"),"1");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("same logical first send races recover one message; conflicting content has one winner",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],request=randomUUID();
   const held="select id from public.events where id="+literal(x.e.id)+" for update;";
   const rs=await heldDrawSql(held,[()=>x.first(a,"incoming","Identical",request),()=>x.first(a,"incoming","Identical",request)]);
   rs.forEach(x.f.ok);assert.deepEqual(rs[0].data,rs[1].data);const c=rs[0].data.conversation_id,key=randomUUID();
   const conflicting=await heldDrawSql("select id from private.conversations where id="+literal(c)+" for update;",[
    ()=>x.send(a,c,"Variant A",key),()=>x.send(a,c,"Variant B",key)]);
   assert.equal(conflicting.filter(r=>!r.error).length,1);assert.equal(conflicting.filter(r=>r.error?.code==="P6102").length,1);
   assert.equal(sql("select last_position from private.conversations where id="+literal(c)+";"),"2");
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("one account near its limit cannot race two conversations in different events past twenty",async()=>{
  const x=await messagingFixture();try{const y=await messagingEvent(x.f),a=x.participants[0];
   const first=x.f.ok(await x.first(a,"incoming","Real quota message")),other=x.f.ok(await y.first(a,"incoming","Real quota message"));
   for(let i=0;i<9;i++)x.f.ok(await x.send(a,first.conversation_id,"Real quota message "+i));
   for(let i=0;i<8;i++)x.f.ok(await y.send(a,other.conversation_id,"Real quota message "+i));
   const requests=[randomUUID(),randomUUID()];
   const rs=await heldDrawSql("select id from auth.users where id="+literal(a.id)+" for update;",[
    ()=>x.send(a,first.conversation_id,"Final slot",requests[0]),()=>y.send(a,other.conversation_id,"Final slot",requests[1])]);
   assert.equal(rs.filter(r=>!r.error).length,1);assert.equal(rs.filter(r=>r.error?.code==="P6103").length,1);
   assert.equal(sql("select count(*) from private.messages m join public.event_members em on em.id=m.sender_member_id where em.user_id="+literal(a.id)+" and m.created_at>clock_timestamp()-interval '1 minute';"),"20");
   const winner=rs.findIndex(r=>!r.error),event=winner===0?x:y,conversation=winner===0?first.conversation_id:other.conversation_id;
   assert.deepEqual(x.f.ok(await event.send(a,conversation,"Final slot",requests[winner])),rs[winner].data);
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("two genuine sends near the hourly conversation boundary permit exactly the 120th message",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],b=x.peer(a,"incoming");await x.reveal(b);
   const c=x.f.ok(await x.first(a,"incoming","First")).conversation_id;
   // Import 118 older records to avoid shortening real clocks or waiting an
   // hour. Both boundary requests below are actual authenticated RPC sends.
   historicalMessages(x,c,118);const requests=[randomUUID(),randomUUID()];
   const rs=await heldDrawSql("select id from private.conversations where id="+literal(c)+" for update;",[
    ()=>x.send(a,c,"Hourly boundary",requests[0]),()=>x.send(b,c,"Hourly boundary",requests[1])]);
   assert.equal(rs.filter(r=>!r.error).length,1);assert.equal(rs.filter(r=>r.error?.code==="P6103").length,1);
   assert.equal(sql("select count(*)||':'||max(position) from private.messages where conversation_id="+literal(c)+";"),"120:120");
   const winner=rs.findIndex(r=>!r.error);assert.deepEqual(x.f.ok(await x.send(winner===0?a:b,c,"Hourly boundary",requests[winner])),rs[winner].data);
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("message send versus acknowledgement has coherent unread state; acknowledgements never regress",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],b=x.peer(a,"incoming");await x.reveal(b);
   const c=x.f.ok(await x.first(a,"incoming","First")).conversation_id,held="select id from private.conversations where id="+literal(c)+" for update;";
   const rs=await heldDrawSql(held,[()=>x.send(a,c,"Second"),()=>x.ack(b,c,1)]);rs.forEach(x.f.ok);
   assert.equal(x.f.ok(await x.discover(b)).conversations.find(v=>v.perspective==="outgoing").unread_count,1);
   const marks=await heldDrawSql(held,[()=>x.ack(b,c,1),()=>x.ack(b,c,2)]);marks.forEach(x.f.ok);
   assert.equal(x.f.ok(await x.ack(b,c,0)).last_read_position,"2");
   assert.equal(x.f.ok(await x.discover(b)).conversations.find(v=>v.perspective==="outgoing").unread_count,0);
  }finally{await cleanupDraws(x.f);}
 });
 await t.test("independent duplicate reports create one evidence row without hiding the message",async()=>{
  const x=await messagingFixture();try{const a=x.participants[0],b=x.peer(a,"incoming");await x.reveal(b);
   const first=x.f.ok(await x.first(a,"incoming","Fictional reportable message")),c=first.conversation_id;
   const rs=await heldDrawSql("select id from private.conversations where id="+literal(c)+" for update;",[
    ()=>x.report(b,first.message.id),()=>x.report(b,first.message.id)]);
   rs.forEach(x.f.ok);assert.deepEqual(rs[0].data,rs[1].data);
   assert.equal(sql("select count(*) from private.abuse_reports where conversation_id="+literal(c)+";"),"1");
   assert.equal(x.f.ok(await x.history(b,c)).messages[0].state,"visible");
  }finally{await cleanupDraws(x.f);}
 });
});
