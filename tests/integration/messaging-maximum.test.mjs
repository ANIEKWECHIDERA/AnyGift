import test from "node:test";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {mkdirSync,writeFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {drawEnvelope,commitDraw,cleanupDraws} from "../support/draw-fixture.mjs";
import {completeGifting,matchingRead,restriction} from "../support/exclusion-fixture.mjs";
import {intent} from "../support/messaging-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
test("genuine fifty-participant draw has at most fifty exact conversations and two own perspectives",{timeout:600000},async()=>{
 const f=await membershipFixture(51,{pace:2100}),observations={discovery_ms:[],first_send_ms:[],history_ms:[],acknowledgement_ms:[]};
 try{
  const e=await f.make({participant_limit:50}),link=await f.invite(e),people=f.users.slice(1),scopes=new Map(),threads=new Map();
  for(const user of people){f.ok(await f.join(user,e,link));await completeGifting(f,user,e);}
  f.ok(await commitDraw(f,await drawEnvelope(f,e)));
  assert.equal(sql("select count(*) from private.conversations where event_id="+literal(e.id)+";"),"0");
  async function measured(group,operation){const began=performance.now(),r=f.ok(await operation());observations[group].push(performance.now()-began);return r;}
  for(const user of people){
   const s=f.ok(await f.call(user,"my_assignment_availability",{p_event_id:e.id,p_include_recipient:false}));scopes.set(user.id,s);
   const d=await measured("discovery_ms",()=>f.call(user,"my_event_conversations",{p_event_id:e.id,...intent(s)}));assert.equal(d.conversations.length,2);assert.equal(d.conversations[1].conversation_id,null);
  }
  assert.equal(sql("select count(*) from private.conversations where event_id="+literal(e.id)+";"),"0");
  for(const [i,user] of people.entries()){
   const sent=await measured("first_send_ms",()=>f.call(user,"send_my_event_message",{p_event_id:e.id,p_perspective:"incoming",...intent(scopes.get(user.id)),p_client_message_id:randomUUID(),p_content:"Fictional private message "+i}));
   threads.set(user.id,sent.conversation_id);assert.equal(sent.message.position,"1");
  }
  assert.equal(sql("select count(*)||':'||count(distinct assignment_id) from private.conversations where event_id="+literal(e.id)+";"),"50:50");
  const references=new Set();
  for(const user of people){
   const s=scopes.get(user.id);f.ok(await f.call(user,"reveal_my_assignment",{p_event_id:e.id,...intent(s)}));
   const d=await measured("discovery_ms",()=>f.call(user,"my_event_conversations",{p_event_id:e.id,...intent(s)}));
   assert.equal(d.conversations.filter(v=>v.state==="active").length,2);assert.equal(new Set(d.conversations.map(v=>v.conversation_id)).size,2);
   const outgoing=d.conversations.find(v=>v.perspective==="outgoing");references.add(outgoing.conversation_id);assert.equal(outgoing.unread_count,1);
   const h=await measured("history_ms",()=>f.call(user,"conversation_messages",{p_conversation_id:outgoing.conversation_id,...intent(s),p_limit:50}));
   assert.equal(h.messages.length,1);assert.equal(h.messages[0].direction,"theirs");
   const otherId=sql("select r.user_id from private.conversations c join public.event_members r on r.id=c.recipient_member_id where c.id="+literal(outgoing.conversation_id)+";");
   assert.equal(h.messages[0].content,"Fictional private message "+people.findIndex(u=>u.id===otherId));
   const wrong=threads.get(people.find(u=>!d.conversations.some(v=>v.conversation_id===threads.get(u.id))).id);
   assert.equal((await f.call(user,"conversation_messages",{p_conversation_id:wrong,...intent(s)})).error?.code,"P0002");
   const ack=await measured("acknowledgement_ms",()=>f.call(user,"acknowledge_conversation_read",{p_conversation_id:outgoing.conversation_id,...intent(s),p_position:"1"}));assert.equal(ack.unread_count,0);
  }
  assert.equal(references.size,50);
  const c=threads.values().next().value;
  // Capture planner node/index names only, never predicates, IDs or messages.
  const plans=[];
  for(const forced of [false,true]){
   const text=sql("begin;"+(forced?"set local enable_seqscan=off;":"")+"explain(format json) select id,position from private.messages where conversation_id="+literal(c)+" and position>0 order by position limit 50;rollback;");
   const begin=text.indexOf("["),end=text.lastIndexOf("]");const parsed=JSON.parse(text.slice(begin,end+1)),nodes=[];
   function walk(n){nodes.push({type:n["Node Type"],...(n["Index Name"]?{index:n["Index Name"]}:{})});for(const child of n.Plans??[])walk(child);}walk(parsed[0].Plan);
   if(forced)assert.ok(nodes.some(n=>n.index));plans.push({sequential_scans_disabled_for_verification:forced,nodes});
  }
  const metrics=Object.fromEntries(Object.entries(observations).map(([name,values])=>{const sorted=[...values].sort((a,b)=>a-b);return [name,{samples:values.length,min:sorted[0],median:sorted[Math.floor(sorted.length/2)],p95:sorted[Math.ceil(sorted.length*.95)-1],max:sorted.at(-1)}];}));
  mkdirSync("artifacts/task-6-1",{recursive:true});writeFileSync("artifacts/task-6-1/messaging-observations.json",JSON.stringify({measured_at:new Date().toISOString(),environment:"Local Docker Desktop only; genuine RPC HTTP/PG durations; single 50-participant event, not production capacity certification",participants:50,conversations:50,messages:50,max_perspectives_per_member:2,metrics,plans},null,2)+"\n");
 }finally{await cleanupDraws(f);}
});
test("two independent three-cycles retain isolated assignment conversations",async()=>{
 const f=await membershipFixture(7);
 try{const e=await f.make({participant_limit:6}),link=await f.invite(e),people=f.users.slice(1);
  for(const user of people){f.ok(await f.join(user,e,link));await completeGifting(f,user,e);}
  let config=f.ok(await matchingRead(f,e));const ids=config.members.map(m=>m.member_id);
  for(const giver of ids.slice(0,3))for(const recipient of ids.slice(3))
   config=f.ok(await restriction(f,e,giver,recipient,{mutual:true,version:config.event_version}));
  f.ok(await commitDraw(f,await drawEnvelope(f,e)));
  const threads=new Map();
  for(const u of people){const s=f.ok(await f.call(u,"my_assignment_availability",{p_event_id:e.id,p_include_recipient:false}));
   const sent=f.ok(await f.call(u,"send_my_event_message",{p_event_id:e.id,p_perspective:"incoming",...intent(s),p_client_message_id:randomUUID(),p_content:"Fictional cycle-local message"}));threads.set(s.member_id,{conversation_id:sent.conversation_id,user:u,scope:s});}
  assert.equal(new Set([...threads.values()].map(v=>v.conversation_id)).size,6);
  const one=threads.get(ids[0]),other=threads.get(ids[3]);
  assert.equal((await f.call(one.user,"conversation_messages",{p_conversation_id:other.conversation_id,...intent(one.scope)})).error?.code,"P0002");
  assert.equal(sql("select count(*) from private.assignments a where a.event_id="+literal(e.id)+" and exists(select 1 from private.matching_exclusions x where x.event_id=a.event_id and x.giver_member_id=a.giver_member_id and x.recipient_member_id=a.recipient_member_id);"),"0");
 }finally{await cleanupDraws(f);}
});
