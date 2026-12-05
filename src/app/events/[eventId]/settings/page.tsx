import Link from "next/link";
import { requireEventPage } from "@/features/events/server";
import { EventShell } from "@/features/events/event-shell";
import { EventWizard } from "@/features/events/wizard";
export const metadata = {title:"Event settings"};
export default async function SettingsPage({params}: {params:Promise<{eventId:string}>}) {
  const {eventId}=await params;
  const {event,events,profile}=await requireEventPage(eventId,"settings",true);
  const editable=["registration_open","registration_closed"].includes(event.status);
  return <EventShell event={event} events={events} active="settings">{editable ? <EventWizard key={event.id} initial={event} timezone={profile.timezone} settings/> : <><h1>Event settings</h1><div className="wizard-note"><h2>{event.status==="draft" ? "Continue in your draft wizard" : "Settings are read-only"}</h2><p>{event.status==="draft" ? "Finish planning and review before publication." : "Cancelled and post-draw events cannot be edited here."}</p>{event.status==="draft" && <Link className="button button-primary" href={`/create/${event.id}`}>Resume draft</Link>}</div></>}</EventShell>;
}
