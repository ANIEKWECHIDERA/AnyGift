import { requireEventPage, eventMembers } from "@/features/events/server";
import { EventShell, Capacity } from "@/features/events/event-shell";
import { deadlineText } from "@/features/events/model";
import { PeopleTabs } from "@/features/invitations/people-tabs";
export const metadata = {title:"Event people"};
export default async function PeoplePage({params}: {params:Promise<{eventId:string}>}) {
  const {eventId}=await params;
  const {event,events}=await requireEventPage(eventId,"people",true);
  const members=await eventMembers(eventId);
  return <EventShell event={event} events={events} active="people"><h1>People</h1><PeopleTabs eventId={eventId} active="participants"/><p className="workspace-intro">Actual memberships for this event. The organiser role and participation role are separate.</p><Capacity event={event}/>
    <div className="people-list">{members.map(member=><article className="workspace-card member-card" key={member.id}><h2>{member.display_name || "Name not supplied"}</h2><dl className="member-details"><div><dt>Organiser role</dt><dd>{member.is_organiser ? "Organiser" : "Not an organiser"}</dd></div><div><dt>Participation role</dt><dd>{member.is_participant ? (member.membership_status==="accepted"&&["approved","not_required"].includes(member.approval_status) ? "Registered gift participant" : "Applicant / registration history") : "Organising only"}</dd></div><div><dt>Membership status</dt><dd>{member.membership_status}</dd></div><div><dt>Approval status</dt><dd>{member.approval_status.replaceAll("_"," ")}</dd></div><div><dt>Joined</dt><dd>{deadlineText(member.joined_at,event.timezone || "UTC")}</dd></div></dl></article>)}</div>
    <p className="supporting text-muted">Manage invitation links in Invitations. Review pending applications in Registration requests. Organiser-initiated removal and role changes remain unavailable. Contacts and confidential administrative notes are not displayed here.</p>
  </EventShell>;
}
