"use client";
import {useEffect,useState} from "react";
import type {EventView,EventMember} from "@/features/events/management-model";
import {RegistrationAction,membershipNoticeKey} from "@/features/registration/action-dialog";
import {terminalMembership,registeredMembership,type MemberManagement} from "./model";
export function MembershipNotice(){
  const [notice,setNotice]=useState("");
  useEffect(()=>{try{const text=sessionStorage.getItem(membershipNoticeKey);sessionStorage.removeItem(membershipNoticeKey);if(text)queueMicrotask(()=>setNotice(text));}catch{/* Status remains available in the saved membership. */}},[]);
  return <p role="status" aria-live="polite">{notice}</p>;
}
export function MemberControls({event,member,management}:{event:EventView;member:EventMember;management:MemberManagement}){
  const terminal=terminalMembership(member.membership_status,member.approval_status),preDraw=["registration_open","registration_closed"].includes(event.status);
  const grant=management.rejoining,active=grant?.status==="active"&&grant.from_version===management.version&&new Date(grant.expires_at).getTime()>new Date(event.server_now).getTime();
  const canAuthorise=event.status==="registration_open"&&(!event.registration_deadline||new Date(event.registration_deadline).getTime()>new Date(event.server_now).getTime());
  return <div className="membership-management"><p className="supporting">Registration round {management.round}</p>
    {management.removal_reason&&<p className="private-reason">Internal removal reason: {management.removal_reason}</p>}
    {preDraw&&!member.is_organiser&&member.is_participant&&registeredMembership(member.membership_status,member.approval_status)&&<RegistrationAction label="Remove participant" title={`Remove ${member.display_name||"this participant"}?`} description={`Remove this gift participant from ${event.name}. Their occupied place will be released, and membership/invitation history retained. An internal reason is required. This does not send a notification.`} path={`/api/v1/members/${member.id}/remove`} body={{expected_version:management.version,expected_event_version:event.version}} notes requiredNote noteField="reason" successMessage="Participant removed. Their place was released and history preserved."/>}
    {!member.is_organiser&&terminal&&<><p className="supporting">Rejoining needs your explicit authorisation and this same account’s acceptance. Authorisation reserves no place, and registration must be available when accepted.</p>
      {grant&&<p>Latest rejoining opportunity: {grant.status} · {grant.availability.replaceAll("_"," ")} · expires {grant.expires_at}</p>}
      {active ? <RegistrationAction label="Revoke rejoining authorisation" title={`Revoke rejoining for ${member.display_name||"this member"}?`} description="The unconsumed opportunity will stop working. Current membership and occupied capacity will not change." path={`/api/v1/invitations/${grant!.id}/revoke`} body={{expected_version:grant!.version}} successMessage="Rejoining authorisation revoked. Membership is unchanged."/> : canAuthorise&&<RegistrationAction label="Authorise rejoining" title={`Authorise ${member.display_name||"this member"} to rejoin?`} description={`Offer another registration attempt for ${event.name}, valid for seven days or until the earlier registration deadline. This registers nobody and reserves no place. The participant discovers it in their workspace and must accept. Your selection serves as approval for that attempt.`} path={`/api/v1/members/${member.id}/rejoining`} body={{expected_version:management.version,expected_event_version:event.version,expiry_days:7}} idempotent successMessage="Rejoining authorised. No place is reserved; the participant must accept."/>}
    </>}
    {!!management.history.length&&<details><summary>Registration history ({management.history.length})</summary>{management.history.map(entry=><div className="membership-history-entry" key={entry.round}><p>Round {entry.round}: {entry.membership_status} · {entry.approval_status.replaceAll("_"," ")}</p>{entry.removed_at&&<p>Removed: {entry.removed_at}</p>}{entry.withdrawn_at&&<p>Withdrawn: {entry.withdrawn_at}</p>}{entry.removal_reason&&<p className="private-reason">Historical internal removal reason: {entry.removal_reason}</p>}</div>)}</details>}
  </div>;
}
