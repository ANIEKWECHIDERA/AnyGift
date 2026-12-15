import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";

// Node-only, physical database fixture construction. Never imported by src/.
// Fixed cyclic test mappings, not a production matching implementation.
export function assembly(eventId,drawId=randomUUID()){
 const e=literal(eventId),d=literal(drawId);
 return `select id from public.events where id=${e} for update;
 insert into private.draw_runs(id,event_id,version_number,draw_type,participant_count,algorithm_version,initiated_by)
 select ${d},v.id,1,'initial',count(m.id),'fictional-cycle-v1',v.organiser_id from public.events v join public.event_members m on m.event_id=v.id and m.is_participant and m.membership_status='accepted' and m.approval_status in ('approved','not_required') where v.id=${e} group by v.id;
 insert into private.draw_members(draw_id,event_id,member_id,gifting_epoch) select ${d},event_id,id,gifting_epoch from public.event_members where event_id=${e} and is_participant and membership_status='accepted' and approval_status in ('approved','not_required');
 insert into private.assignments(event_id,draw_id,giver_member_id,recipient_member_id) select event_id,draw_id,member_id,coalesce(lead(member_id) over(order by member_id),first_value(member_id) over(order by member_id)) from private.draw_members where draw_id=${d};
 update public.events set status='draw_completed',active_draw_id=${d},first_draw_id=${d},first_draw_at=(select created_at from private.draw_runs where id=${d}),version=version+1 where id=${e};`;
}
export async function prepareAssignmentEvent(f,{participating=false,commit=true}={}){
 const people=participating?f.users.slice(0,3):f.users.slice(1,4);
 const event=await f.make({participant_limit:8,organiser_participates:participating}),link=await f.invite(event),individual=await f.invite(event,f.users[4]);
 for(const user of people){
  if(user!==f.owner)f.ok(await f.join(user,event,link));
  const own=f.ok(await f.call(user,"my_gift_profile",{p_event_id:event.id}));
  f.ok(await f.call(user,"save_my_gift_profile",{p_event_id:event.id,p_expected_version:0,p_expected_event_version:own.event_version,p_request_id:randomUUID(),p_config:{gift_preference_mode:"surprise",personal_note:"CONFIDENTIAL_GIFT_CANARY"},p_complete:true,p_discard_wishlist:false}));
 }
 const preliminary=f.ok(await f.call(f.owner,"event_draw_readiness",{p_event_id:event.id}));
 // These physical fixed-cycle fixtures represent historical storage, not a
 // production initial draw. Preserve their nullable organiser display name.
 if(participating){assert.equal(preliminary.preliminary_ready,false);assert.deepEqual(preliminary.blockers,["DISPLAY_NAME_REQUIRED"]);}else assert.equal(preliminary.preliminary_ready,true);
 const drawId=randomUUID();if(commit)sql(`begin;${assembly(event.id,drawId)}commit;`);
 return {event,link,individual,drawId,people};
}
export async function cleanupAssignments(f){
 // Explicit physical-admin opt-in, scoped solely to random owned fixture IDs.
 // The production role/authenticator cannot enable this maintenance boundary.
 if(f.owned.length){const ids=f.owned.map(literal).join(",");sql(`begin;
 set local anygift.assignment_maintenance='on';
 update public.events set active_draw_id=null,first_draw_id=null,first_draw_at=null where id in(${ids});
 delete from private.assignments where event_id in(${ids});
 delete from private.draw_members where event_id in(${ids});
 delete from private.draw_runs where event_id in(${ids});
 delete from public.events where id in(${ids});commit;`);}
 await f.cleanup();
}
export function independentSql(source){
 return new Promise((resolve,reject)=>{
  const child=spawn("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-v","VERBOSITY=verbose","-At"],{windowsHide:true,stdio:["pipe","pipe","pipe"]});
  let error="";child.stderr.on("data",chunk=>{error+=chunk;});child.stdout.resume();
  child.on("error",()=>reject(new Error("Independent local database connection unavailable")));
  child.on("close",status=>resolve({ok:status===0,code:error.match(/ERROR:\s+([0-9A-Z]{5}):/)?.[1]??null,constraint:error.match(/CONSTRAINT NAME:\s+(\w+)/)?.[1]??null}));
  child.stdin.end(source);
 });
}
