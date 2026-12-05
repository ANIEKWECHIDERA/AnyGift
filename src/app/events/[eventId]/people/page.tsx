import { requireEventPage, eventMembers } from "@/features/events/server";
import { EventShell, Capacity } from "@/features/events/event-shell";
import { deadlineText } from "@/features/events/model";
import { PeopleTabs } from "@/features/invitations/people-tabs";
import {memberManagement} from "@/features/membership/server";
import {MemberControls,MembershipNotice} from "@/features/membership/management-controls";
import {eventReadiness} from "@/features/gifting/readiness-server";
import {readinessMembershipLabel} from "@/features/gifting/readiness-model";
import {RefreshOutcome} from "@/features/registration/action-dialog";
export const metadata = {title:"Event people"};
export default async function PeoplePage({params}: {params:Promise<{eventId:string}>}) {
  const {eventId}=await params;
  const {event,events}=await requireEventPage(eventId,"people",true);
  const members=await eventMembers(eventId);
  const management=new Map((await memberManagement(eventId)).map(value=>[value.id,value]));
  const readiness=event.status!=="draft"?await eventReadiness(eventId).catch(()=>null):null;
  return <EventShell event={event} events={events} active="people"><h1>People</h1><PeopleTabs eventId={eventId} active="participants"/><p className="workspace-intro">Actual memberships for this event. The organiser role and participation role are separate.</p><MembershipNotice/><Capacity event={event}/>
    <section className="workspace-card"><h2>Gifting confirmation indicators</h2><p>These minimal indicators do not disclose private preferences or establish matching feasibility. Membership approval is separate from gifting confirmation.</p>{readiness?<p className="supporting">Snapshot: {readiness.measured_at} ? Event version {readiness.event_version}. Refresh to check roster or account changes.</p>:<p role="alert">{event.status==="draft"?"Gifting readiness starts after publication.":"Gifting status could not be loaded. No completion is assumed."}</p>}<RefreshOutcome/></section><div className="people-list">{members.map(member=><article className="workspace-card member-card" key={member.id}><h2>{member.display_name || "Name not supplied"}</h2><dl className="member-details"><div><dt>Organiser role</dt><dd>{member.is_organiser ? "Organiser" : "Not an organiser"}</dd></div><div><dt>Participation role</dt><dd>{member.is_participant ? (member.membership_status==="accepted"&&["approved","not_required"].includes(member.approval_status) ? "Registered gift participant" : "Applicant / registration history") : "Organising only"}</dd></div><div><dt>Membership status</dt><dd>{member.membership_status}</dd></div><div><dt>Approval status</dt><dd>{member.approval_status.replaceAll("_"," ")}</dd></div><div><dt>Gifting requirements</dt><dd>{readinessMembershipLabel(member,readiness,member.id)}</dd></div><div><dt>Joined</dt><dd>{deadlineText(member.joined_at,event.timezone || "UTC")}</dd></div></dl>{management.get(member.id)&&<MemberControls event={event} member={member} management={management.get(member.id)!}/>}</article>)}</div>
    <p className="supporting text-muted">Manage invitation links in Invitations. Review pending applications in Registration requests. Pre-draw removal and account-bound rejoining are controlled here. Role changes and ownership transfer remain unavailable. Internal removal reasons and history are visible only to the controlling organiser.</p>
  </EventShell>;
}
