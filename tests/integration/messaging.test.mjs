import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {messagingFixture,cleanupDraws,intent} from "../support/messaging-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
const keys=(value,expected)=>assert.deepEqual(Object.keys(value).sort(),expected.split(",").sort());
const messageKeys=m=>keys(m,"id,position,direction,sender_label,content,created_at,state");
test("Task 6.1 genuine assignment conversations and private projections",async t=>{
 const x=await messagingFixture(),{f,e}=x,[a]=x.participants,b=x.peer(a,"incoming");let c,first,reply,request;
 try{
 await t.test("read-only discovery has exactly two masked perspectives and creates nothing",async()=>{
  for(const u of x.participants){const d=f.ok(await x.discover(u));keys(d,"event_id,member_id,participation_epoch,draw_context,available,conversations");assert.equal(d.available,true);assert.equal(d.conversations.length,2);
   const [incoming,outgoing]=d.conversations;keys(incoming,"perspective,label,state,conversation_id,recipient_display_name,unread_count");
   assert.equal(incoming.label,"My Secret Santa");assert.equal(incoming.recipient_display_name,null);assert.equal(incoming.state,"not_started");assert.equal(incoming.unread_count,0);
   assert.equal(outgoing.state,"reveal_required");assert.equal(outgoing.conversation_id,null);assert.equal(outgoing.recipient_display_name,null);assert.equal(outgoing.unread_count,null);
  }
  assert.equal(sql("select count(*) from private.conversations where event_id="+literal(e.id)+";"),"0");
  assert.equal(sql("select count(*) from private.assignments where event_id="+literal(e.id)+" and revealed_at is not null;"),"0");
 });
 await t.test("recipient may first-send incoming before giver reveal without an alternative reveal path",async()=>{
  request=randomUUID();first=f.ok(await x.first(a,"incoming","Fictional first message",request));c=first.conversation_id;
  keys(first,"conversation_id,perspective,message");messageKeys(first.message);assert.equal(first.message.direction,"mine");assert.equal(first.message.sender_label,"You");assert.equal(first.message.position,"1");
  assert.equal((await x.first(b,"outgoing","Must not reveal")).error?.code,"P6101");
  assert.equal((await x.history(b,c)).error?.code,"P6101");
  const d=f.ok(await x.discover(b)).conversations.find(v=>v.perspective==="outgoing");
  assert.equal(d.conversation_id,null);assert.equal(d.unread_count,null);assert.equal(d.state,"reveal_required");
  assert.equal(sql("select count(*) from private.assignments where event_id="+literal(e.id)+" and revealed_at is not null;"),"0");
 });
 await t.test("personal reveal unlocks the same retained relationship with caller-relative labels",async()=>{
  await x.reveal(b);const d=f.ok(await x.discover(b)).conversations.find(v=>v.perspective==="outgoing");assert.equal(d.conversation_id,c);assert.equal(d.unread_count,1);
  const before=sql("select count(*) from private.conversation_reads;");
  const h=f.ok(await x.history(b,c));keys(h,"conversation_id,perspective,messages,direction,has_more,next_cursor");assert.equal(h.messages.length,1);
  messageKeys(h.messages[0]);assert.equal(h.messages[0].direction,"theirs");assert.equal(h.messages[0].sender_label,"My Recipient");
  assert.equal(sql("select count(*) from private.conversation_reads;"),before);
  reply=f.ok(await x.send(b,c,"Fictional reply"));const incoming=f.ok(await x.history(a,c));assert.equal(incoming.messages[1].direction,"theirs");assert.equal(incoming.messages[1].sender_label,"My Secret Santa");
  for(const u of f.users){assert.ok(!JSON.stringify(incoming).includes(u.id));assert.ok(!JSON.stringify(incoming).includes(u.email));}
 });
 await t.test("identical logical retries recover one committed message and conflicting reuse fails",async()=>{
  const recovered=f.ok(await x.first(a,"incoming","Fictional first message",request));assert.deepEqual(recovered,first);
  assert.equal((await x.first(a,"incoming","Different content",request)).error?.code,"P6102");
  assert.equal(sql("select last_position from private.conversations where id="+literal(c)+";"),"2");
 });
 await t.test("explicit own read acknowledgements are bounded and monotonic without counterpart receipts",async()=>{
  let d=f.ok(await x.discover(a)).conversations.find(v=>v.perspective==="incoming");assert.equal(d.unread_count,1);
  const r=f.ok(await x.ack(a,c,2));keys(r,"conversation_id,last_read_position,unread_count");assert.equal(r.last_read_position,"2");assert.equal(r.unread_count,0);
  assert.equal(f.ok(await x.ack(a,c,1)).last_read_position,"2");assert.equal((await x.ack(a,c,3)).error?.code,"22023");
  assert.equal((await x.ack(a,c,"9223372036854775808")).error?.code,"22023");
  d=f.ok(await x.discover(b)).conversations.find(v=>v.perspective==="outgoing");assert.equal(d.unread_count,1);
 });
 await t.test("reports are received-message-only, duplicate-safe, private and do not automatically hide",async()=>{
  const r=f.ok(await x.report(a,reply.message.id,"spam_scam","Fictional explanation"));keys(r,"report_id,submitted");assert.equal(r.submitted,true);
  assert.deepEqual(f.ok(await x.report(a,reply.message.id,"spam_scam","Fictional explanation")),r);
  assert.equal((await x.report(a,reply.message.id,"other")).error?.code,"P6102");
  assert.equal((await x.report(a,first.message.id)).error?.code,"22023");
  const h=f.ok(await x.history(a,c));assert.equal(h.messages[1].content,"Fictional reply");assert.equal(h.messages[1].state,"visible");
 });
 await t.test("hidden messages retain order as safe tombstones and never count as unread",async()=>{
  sql("begin;select id from private.conversations where id="+literal(c)+" for update;update private.messages set moderation_status='hidden' where id="+literal(first.message.id)+";commit;");
  const h=f.ok(await x.history(b,c));assert.equal(h.messages[0].content,null);assert.equal(h.messages[0].state,"unavailable");
  assert.equal(f.ok(await x.discover(b)).conversations.find(v=>v.perspective==="outgoing").unread_count,0);
  messageKeys(h.messages[0]);
 });
 await t.test("Unicode, emoji, links, plain HTML text and legitimate line breaks remain literal",async()=>{
  const content="Fictional \u65e5\u672c\u8a9e \ud83c\udf81 \ud83d\udc69\u200d\ud83d\udcbb\nline two\r\nhttps://example.test/gift <script>plain text</script>";
  const m=f.ok(await x.send(a,c,content));assert.equal(m.message.content,content);messageKeys(m.message);
  assert.equal(f.ok(await x.send(a,c,"\ud83c\udf81".repeat(2000))).message.content,"\ud83c\udf81".repeat(2000));
  for(const bad of [""," \t\r\n\u00a0","\u0001","x".repeat(2001),"\ud83c\udf81".repeat(2001)])assert.equal((await x.send(a,c,bad)).error?.code,"22023");
 });
 await t.test("unrelated, organiser-only, anonymous and service-role requests cannot read or send",async()=>{
  const third=x.participants.find(u=>u!==a&&u!==b);
  const original=await x.scope(a);
  for(const u of [third,f.owner,f.users[4]]){assert.equal((await x.history(u,c,{},original)).error?.code,"P0002");assert.ok((await x.send(u,c,"Not authorised",randomUUID(),original)).error);}
  assert.equal((await x.history(third,c)).error?.code,"P0002");
  for(const client of [f.auth.publicClient(),f.auth.admin])for(const name of ["conversations","messages","conversation_reads","abuse_reports"]){
   assert.ok((await client.schema("private").from(name).select("*")).error);
  }
  const own=await x.scope(a);for(const client of [f.auth.publicClient(),f.auth.admin])assert.ok((await client.rpc("conversation_messages",{p_conversation_id:c,...intent(own)})).error);
 });
 await t.test("stale member, period and draw intent cannot transfer authority",async()=>{
  const s=await x.scope(a);
  for(const changed of [{...s,member_id:randomUUID()},{...s,participation_epoch:"999"},{...s,draw_context:"0".repeat(64)}]){
   assert.ok((await x.history(a,c,{},changed)).error);assert.ok((await x.send(a,c,"Stale message",randomUUID(),changed)).error);
  }
  assert.ok((await x.history(b,c,{},s)).error);
 });
 await t.test("counterparty moderation restricts communication without explaining or erasing history",async()=>{
  const count=sql("select count(*) from private.messages where conversation_id="+literal(c)+";");
  for(const status of ["suspended","deletion_pending"]){sql("update public.profiles set account_status='"+status+"' where id="+literal(b.id)+";");
   try{assert.equal((await x.history(a,c)).error?.code,"P6101");assert.equal((await x.send(a,c,"Unavailable")).error?.code,"P6101");
    assert.equal(f.ok(await x.discover(a)).conversations.find(v=>v.perspective==="incoming").state,"unavailable");}
   finally{sql("update public.profiles set account_status='active' where id="+literal(b.id)+";");}
  }
  assert.equal(sql("select count(*) from private.messages where conversation_id="+literal(c)+";"),count);
 });
 await t.test("an actually logged-out session's still-issued JWT cannot recover a successful send",async()=>{
  const s=await x.scope(a),session=(await a.client.auth.getSession()).data.session,old=f.auth.publicClient();
  assert.ok(!(await old.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token})).error);
  assert.ok(!(await a.client.auth.signOut({scope:"local"})).error);
  assert.equal((await x.first({client:old},"incoming","Fictional first message",request,s)).error?.code,"42501");
 });
 }finally{await cleanupDraws(f);}
});
test("pre-draw discovery is read-only and chat-disabled committed draws fail closed",async()=>{
 for(const options of [{draw:false},{chat:false}]){const x=await messagingFixture(options);try{
  const a=x.participants[0],d=await x.discover(a);
  if(options.draw===false){assert.equal(x.f.ok(d).available,false);assert.deepEqual(x.f.ok(d).conversations,[]);}
  else assert.equal(d.error?.code,"P6101");
  assert.equal((await x.first(a,"incoming","Unavailable")).error?.code,"P6101");
  assert.equal(sql("select count(*) from private.conversations where event_id="+literal(x.e.id)+";"),"0");
 }finally{await cleanupDraws(x.f);}}
});
