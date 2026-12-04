import Link from "next/link";
import { CheckCircle2, ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { requireActive } from "@/features/auth/account";
import { WorkspaceShell } from "@/features/account/workspace-shell";
import { ownedEvents } from "@/features/events/server";
import { EventReview } from "@/features/events/review";
import { uuid } from "@/features/events/model";
export const metadata = { title: "Event summary" };
export default async function EventPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ published?: string }> }) {
  const { eventId } = await params;
  const { profile } = await requireActive(`/events/${eventId}`);
  if (!uuid(eventId)) notFound();
  const [event] = await ownedEvents(eventId);
  if (!event) notFound();
  const confirmed = (await searchParams).published === "1" && event.status === "registration_open" && !!event.published_at;
  return <WorkspaceShell name={profile.full_name} active="events">
    <Link className="nav-link" href="/dashboard"><ArrowLeft size={16} aria-hidden="true"/>My Events</Link>
    <p className="eyebrow text-primary">Your gift exchange</p><h1>{event.name || "Untitled draft"}</h1>
    {confirmed && <div className="wizard-note publication-confirmation" role="status"><CheckCircle2 size={24} aria-hidden="true"/><div><h2>Your event is published</h2><p>Registration is open. No assignments have been generated.</p></div></div>}
    <p className="workspace-intro">Status: <strong>{event.status.replaceAll("_"," ")}</strong> · Version {event.version}</p>
    {event.status === "draft" && <Link href={`/create/${event.id}`} className="button button-primary">Resume draft</Link>}
    <div className="workspace-card"><EventReview event={event}/></div>
    <p className="supporting text-muted">This is your event summary. Invitations, participant registration, the organiser dashboard, messaging and draws will be available in later milestones.</p>
  </WorkspaceShell>;
}
