import {randomUUID} from "node:crypto";
import {membershipFixture} from "./membership-fixture.mjs";
import {completeGifting,cleanupExclusions as cleanupDraws} from "./exclusion-fixture.mjs";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";
export {cleanupDraws};
export const intent=s=>({p_expected_member:s.member_id,p_expected_epoch:s.participation_epoch,p_expected_context:s.draw_context});
export async function messagingFixture(options={}){
 const f=await membershipFixture(5);
 try{return await messagingEvent(f,options);}catch(error){await cleanupDraws(f);throw error;}
}
export async function messagingEvent(f,{participating=false,draw=true,chat=true}={}){
  const e=await f.make({participant_limit:5,organiser_participates:participating,anonymous_chat_enabled:chat}),link=await f.invite(e);
  const participants=[...(participating?[f.owner]:[]),...f.users.slice(1,participating?3:4)];
  for(const user of participants.filter(u=>u!==f.owner))f.ok(await f.join(user,e,link));
  if(participating){const r=await f.workspace(f.owner,e);f.ok(await f.call(f.owner,"save_my_event_name",{p_event_id:e.id,p_expected_version:r.membership.version,p_expected_event_version:r.event_version,p_display_name:"Fictional organiser"}));}
  for(const u of participants)await completeGifting(f,u,e);
  const scope=async u=>f.ok(await f.call(u,"my_assignment_availability",{p_event_id:e.id,p_include_recipient:false}));
  const discover=async(u,s)=>f.call(u,"my_event_conversations",{p_event_id:e.id,...intent(s??await scope(u))});
  const first=async(u,side,content,request=randomUUID(),s)=>f.call(u,"send_my_event_message",{p_event_id:e.id,p_perspective:side,...intent(s??await scope(u)),p_client_message_id:request,p_content:content});
  const send=async(u,c,content,request=randomUUID(),s)=>f.call(u,"send_conversation_message",{p_conversation_id:c,...intent(s??await scope(u)),p_client_message_id:request,p_content:content});
  const history=async(u,c,page={},s)=>f.call(u,"conversation_messages",{p_conversation_id:c,...intent(s??await scope(u)),...page});
  const ack=async(u,c,position,s)=>f.call(u,"acknowledge_conversation_read",{p_conversation_id:c,...intent(s??await scope(u)),p_position:String(position)});
  const report=async(u,m,reason="harassment",explanation=null,s)=>f.call(u,"report_conversation_message",{p_message_id:m,...intent(s??await scope(u)),p_reason:reason,p_explanation:explanation});
  const reveal=async u=>f.ok(await f.call(u,"reveal_my_assignment",{p_event_id:e.id,...intent(await scope(u))}));
  const peer=(u,side)=>{const id=sql("select peer.user_id from private.assignments a join public.events e on e.id=a.event_id and e.active_draw_id=a.draw_id join public.event_members own on own.event_id=e.id and own.user_id="+literal(u.id)+" join public.event_members peer on peer.event_id=e.id and peer.id=case when "+(side==="incoming"?"a.recipient_member_id":"a.giver_member_id")+"=own.id then "+(side==="incoming"?"a.giver_member_id":"a.recipient_member_id")+" end where e.id="+literal(e.id)+";");return participants.find(p=>p.id===id);};
  if(draw){const {drawEnvelope,commitDraw}=await import("./draw-fixture.mjs");f.ok(await commitDraw(f,await drawEnvelope(f,e)));}
  return {f,e,participants,scope,discover,first,send,history,ack,report,reveal,peer};
}
