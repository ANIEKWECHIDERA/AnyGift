import { requireEventPage } from "./server";
import { EventShell } from "./event-shell";
export async function UnavailableEventSection({id,section}: {id:string;section:"draw"|"updates"}) {
  const {event,events}=await requireEventPage(id,section,true);
  return <EventShell event={event} events={events} active={section}><h1>{section==="draw" ? "Draw" : "Updates"}</h1><div className="workspace-card"><h2>Not available yet</h2><p>{section==="draw" ? "Matching, assignments and the wheel reveal will arrive in a later milestone. No draw can be started here." : "Announcements and notifications will arrive in the communication sprint. No updates or notifications are simulated."}</p></div></EventShell>;
}
