import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { requireEventPage } from "@/features/events/server";
import { EventReview } from "@/features/events/review";
import { EventShell, Capacity } from "@/features/events/event-shell";
import { availabilityText } from "@/features/events/management-model";
import { LifecycleControls } from "@/features/events/lifecycle-controls";
export const metadata = { title: "Event overview" };
export default async function EventPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ published?: string }> }) {
  const { eventId } = await params;
  const {event,events} = await requireEventPage(eventId);
  const confirmed = (await searchParams).published === "1" && event.status === "registration_open" && !!event.published_at;
  return <EventShell event={event} events={events} active="overview">
    <p className="eyebrow text-primary">Your gift exchange</p><h1>{event.name || "Untitled draft"}</h1>
    {confirmed && <div className="wizard-note publication-confirmation" role="status"><CheckCircle2 size={24} aria-hidden="true"/><div><h2>Your event is published</h2><p>Registration is open. No assignments have been generated.</p></div></div>}
    <p className="workspace-intro">Status: <strong>{event.status.replaceAll("_"," ")}</strong> · Version {event.version}</p>
    <section className="wizard-note" aria-label="Event guidance">{event.status === "cancelled" && <h2>Event cancelled</h2>}<p>{event.viewer_is_organiser ? availabilityText(event) : event.status === "cancelled" ? "This event is cancelled and remains available as read-only history." : "Your authorised event summary. Open your participant workspace to see your current registration status."}</p>
      {event.viewer_is_organiser && event.cancellation_reason && <><h3>Confidential cancellation reason</h3><p className="private-reason">{event.cancellation_reason}</p><p className="supporting text-muted">Visible only to the controlling organiser.</p></>}
      {event.viewer_is_organiser && <p className="supporting text-muted">Availability checked at {new Intl.DateTimeFormat("en",{dateStyle:"medium",timeStyle:"medium",timeZone:event.timezone || "UTC"}).format(new Date(event.server_now))} ({event.timezone || "UTC"}). Refresh this page to check again.</p>}
    </section>
    {event.status === "draft" && <Link href={`/create/${event.id}`} className="button button-primary">Resume draft</Link>}
    {event.viewer_is_organiser && <Capacity event={event}/>}
    <div className="workspace-card"><EventReview event={event}/></div>
    <LifecycleControls event={event}/>
    <p className="supporting text-muted">Invitations and requests are managed in People. Messaging, gifting profiles and draws remain future features.</p>
  </EventShell>;
}
