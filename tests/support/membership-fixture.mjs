import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {localAuth} from "./local-auth.mjs";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";
export async function membershipFixture(count=6,{pace=0}={}){
 const auth=localAuth(),users=[],owned=[];
 try{for(let n=0;n<count;n++){
  if(n&&pace)await new Promise(resolve=>setTimeout(resolve,pace));
  const email=auth.email(),password=`${randomUUID()}-Aa1!`,r=await auth.admin.auth.admin.createUser({email,password,email_confirm:true});assert.ok(!r.error,"Fictional verified account created");
  const client=auth.publicClient();assert.ok(!(await client.auth.signInWithPassword({email,password})).error,"Genuine password-grant JWT issued without changing Auth limits");users.push({id:r.data.user.id,email,client});
 }}catch(error){await auth.cleanup();throw error;}
 const owner=users[0],call=async(user,name,args)=>user.client.rpc(name,args),ok=r=>{assert.ok(!r.error,`RPC failed with ${r.error?.code}`);return r.data;};
 const view=async e=>ok(await call(owner,"event_workspace",{p_event_id:e.id}))[0];
 const workspace=async(user,e)=>ok(await call(user,"participant_workspace",{p_event_id:e.id}))[0];
 async function make(config={}){const r=ok(await call(owner,"create_draft_event",{p_creation_key:randomUUID(),p_config:{name:"Fictional membership exchange",timezone:"Africa/Lagos",exchange_type:"physical",participant_limit:3,...config}}));owned.push(r[0].event_id);return ok(await call(owner,"publish_draft_event",{p_event_id:r[0].event_id,p_expected_version:1}));}
 async function invite(e,user){return ok(await call(owner,"issue_event_invitation",{p_event_id:e.id,p_expected_version:(await view(e)).version,p_request_id:randomUUID(),p_config:user?{invitation_type:"individual",invitee_email:user.email}:{invitation_type:"general"}}));}
 const join=async(user,e,link,version)=>call(user,"accept_event_invitation",{p_token:link.token,p_display_name:"Fictional participant",p_expected_version:version??(await view(e)).version});
 const requests=async e=>ok(await call(owner,"event_join_requests",{p_event_id:e.id}));
 const review=async(e,r,decision="approved",version)=>call(owner,"review_join_request",{p_request_id:r.id,p_expected_version:r.version,p_expected_event_version:version??(await view(e)).version,p_decision:decision,p_note:"Confidential fictional decision"});
 const remove=async(e,m,version,reason="Confidential fictional removal")=>call(owner,"remove_event_participant",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:version??(await view(e)).version,p_reason:reason});
 const withdraw=async(user,e,m,version)=>call(user,"withdraw_event_membership",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:version??(await view(e)).version});
 const authorise=async(e,m,key=randomUUID(),version)=>call(owner,"authorise_member_rejoining",{p_member_id:m.id,p_expected_version:m.version,p_expected_event_version:version??(await view(e)).version,p_request_id:key});
 const accept=async(user,e,m,grant,version)=>call(user,"accept_member_rejoining",{p_invitation_id:grant.id,p_expected_version:m.version,p_expected_event_version:version??(await view(e)).version,p_display_name:"Fictional returning participant"});
 const manage=async(e,action,version)=>call(owner,"manage_event_registration",{p_event_id:e.id,p_expected_version:version??(await view(e)).version,p_action:action,...(action==="cancel"?{p_reason:"Fictional cancellation"}:{})});
 function invariant(e){const r=JSON.parse(sql(`select json_build_object('occupied',private.occupied_event_places(id),'capacity',participant_limit,'members',(select count(*) from public.event_members where event_id=e.id),'accounts',(select count(distinct user_id) from public.event_members where event_id=e.id),'owner_count',(select count(*) from public.event_members where event_id=e.id and is_organiser),'owner_parity',(select is_participant=e.organiser_participates from public.event_members where event_id=e.id and is_organiser)) from public.events e where id=${literal(e.id)};`));assert.ok(r.occupied<=r.capacity);assert.equal(r.members,r.accounts);assert.equal(r.owner_count,1);assert.equal(r.owner_parity,true);return r;}
 return {auth,users,owner,owned,call,ok,view,workspace,make,invite,join,requests,review,remove,withdraw,authorise,accept,manage,invariant,async cleanup(){if(owned.length)sql(`delete from public.events where id in (${owned.map(literal).join(",")});`);await auth.cleanup();}};
}
