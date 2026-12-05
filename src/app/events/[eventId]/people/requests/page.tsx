import { requireEventPage } from "@/features/events/server";
import { EventShell } from "@/features/events/event-shell";
import { PeopleTabs } from "@/features/invitations/people-tabs";
import { Capacity } from "@/features/events/event-shell";
import { joinRequests } from "@/features/registration/server";
import { RequestManager } from "@/features/registration/request-manager";
export const metadata = {title:"Registration requests"};
export default async function RequestsPage({params}: {params:Promise<{eventId:string}>}) {
  const {eventId}=await params;
  const {event,events}=await requireEventPage(eventId,"people/requests",true);
  const requests=await joinRequests(eventId);
  return <EventShell event={event} events={events} active="people"><h1>Registration requests</h1><PeopleTabs eventId={eventId} active="requests"/><Capacity event={event}/><p>Pending requests reserve no place. Existing requests can be reviewed after registration closes or its deadline passes, before the first draw. Internal notes are private to you.</p><RequestManager requests={requests} eventVersion={event.version}/></EventShell>;
}
