import { requireEventPage } from "@/features/events/server";
import { EventShell } from "@/features/events/event-shell";
import { PeopleTabs } from "@/features/invitations/people-tabs";
export const metadata = {title:"Registration requests"};
export default async function RequestsPage({params}: {params:Promise<{eventId:string}>}) {
  const {eventId}=await params;
  const {event,events}=await requireEventPage(eventId,"people/requests",true);
  return <EventShell event={event} events={events} active="people"><h1>Registration requests</h1><PeopleTabs eventId={eventId} active="requests"/><section className="workspace-card"><h2>Not available yet</h2><p>Invitation claiming, participant registration and approval requests arrive in a future update. No requests are being collected.</p></section></EventShell>;
}
