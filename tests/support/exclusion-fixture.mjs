import {randomUUID} from "node:crypto";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";
import {cleanupAssignments} from "./assignment-fixture.mjs";
export const matchingRead=(f,e,user=f.owner,after)=>f.call(user,"event_matching_configuration",{p_event_id:e.id,...after?{p_after:after}:{}});
export const restriction=(f,e,g,r,{mutual=false,action="add",version,user=f.owner}={})=>f.call(user,"change_matching_exclusions",{p_event_id:e.id,p_expected_version:version,p_giver_member_id:g,p_recipient_member_id:r,p_mutual:mutual,p_action:action});
export async function exclusionEvent(f,{participants=f.users.slice(1,4),participating=false,longName=false}={}){
 const e=await f.make({participant_limit:8,organiser_participates:participating}),link=await f.invite(e);
 for(const [i,user] of participants.entries())f.ok(await f.call(user,"accept_event_invitation",{p_token:link.token,p_display_name:`Fictional participant ${String.fromCharCode(65+i)}${longName&&i===0?" ? "+"longname".repeat(18):""}`,p_expected_version:(await f.view(e)).version}));
 return {e,link};
}
export async function cleanupExclusions(f){
 if(f.owned.length)sql('begin;set local anygift.assignment_maintenance=\'on\';'+
  ['abuse_reports','conversation_reads','messages','conversations'].map(table=>
   table==='abuse_reports'||table==='conversations'
    ?'delete from private.'+table+' where event_id in('+f.owned.map(literal).join(',')+');'
    :'delete from private.'+table+' where conversation_id in(select id from private.conversations where event_id in('+f.owned.map(literal).join(',')+'));').join('')+'commit;');
 if(f.owned.length)sql(`begin;set local anygift.assignment_maintenance='on';delete from private.assignment_disclosure_audit where event_id in(${f.owned.map(literal).join(",")});delete from private.disclosure_authorizations where event_id in(${f.owned.map(literal).join(",")});commit;`);
 if(f.owned.length)sql(`begin;set local anygift.assignment_maintenance='on';delete from private.draw_requests where event_id in(${f.owned.map(literal).join(",")});delete from private.matching_exclusions where event_id in(${f.owned.map(literal).join(",")});commit;`);
 await cleanupAssignments(f);
}
export async function completeGifting(f,user,e){const own=f.ok(await f.call(user,"my_gift_profile",{p_event_id:e.id}));return f.ok(await f.call(user,"save_my_gift_profile",{p_event_id:e.id,p_expected_version:own.profile?.version??0,p_expected_event_version:own.event_version,p_request_id:randomUUID(),p_config:{gift_preference_mode:"surprise"},p_complete:true,p_discard_wishlist:false}));}
