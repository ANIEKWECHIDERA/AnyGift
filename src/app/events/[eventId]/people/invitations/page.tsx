import { requireEventPage } from "@/features/events/server";
import { EventShell } from "@/features/events/event-shell";
import { PeopleTabs } from "@/features/invitations/people-tabs";
import { InvitationManager } from "@/features/invitations/invitation-manager";
import { invitations } from "@/features/invitations/server";
export const metadata = {title:"Invitations"};
export default async function InvitationsPage({params}: {params:Promise<{eventId:string}>}) {
  const {eventId}=await params;
  const {event,events}=await requireEventPage(eventId,"people/invitations",true);
  const records=await invitations(eventId);
  return <EventShell event={event} events={events} active="people"><h1>Invitations</h1><PeopleTabs eventId={eventId} active="invitations"/><InvitationManager event={event} initial={records}/></EventShell>;
}
