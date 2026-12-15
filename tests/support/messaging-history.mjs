import assert from "node:assert/strict";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";
// Explicit physical historical fixture import, not a production send path.
// Real quota-boundary attempts and all primary journeys still use genuine RPCs.
export function historicalMessages(x,conversation,count,{sender="alternate"}={}){
 assert.ok(x.f.owned.includes(x.e.id));assert.ok(Number.isInteger(count)&&count>0&&count<=200);
 assert.ok(["alternate","giver","recipient"].includes(sender));
 const c=literal(conversation),e=literal(x.e.id);
 assert.equal(sql("select count(*) from private.conversations where id="+c+" and event_id="+e+";"),"1");
 const member=sender==="giver"?"c.giver_member_id":sender==="recipient"?"c.recipient_member_id":"case when i%2=0 then c.giver_member_id else c.recipient_member_id end";
 sql("begin;set local anygift.assignment_maintenance='on';select id from private.conversations where id="+c+" for update;"+
  "update private.conversations set created_at=clock_timestamp()-interval '3 minutes',last_position=last_position+"+count+" where id="+c+";"+
  "update private.messages set created_at=clock_timestamp()-interval '3 minutes' where conversation_id="+c+";"+
  "insert into private.messages(conversation_id,sender_member_id,client_message_id,content,position,created_at) "+
  "select c.id,"+member+",gen_random_uuid(),'Fictional historical message '||i,c.last_position-"+count+"+i,clock_timestamp()-interval '2 minutes'+i*interval '1 microsecond' "+
  "from private.conversations c cross join generate_series(1,"+count+") i where c.id="+c+";commit;");
}
