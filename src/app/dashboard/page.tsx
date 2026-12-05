import Link from "next/link";
import { Gift, ArrowUpRight, UserRound } from "lucide-react";
import { requireActive } from "@/features/auth/account";
import { WorkspaceShell } from "@/features/account/workspace-shell";
import { myEvents } from "@/features/events/server";

import { eventFilters, filterEvents, roleText, type EventFilter } from "@/features/events/management-model";

export const metadata = { title: "My Events" };
export default async function Dashboard({searchParams}: {searchParams:Promise<{filter?:string}>}) {
  const { profile } = await requireActive("/dashboard");
  const allEvents = await myEvents();
  const selected=(await searchParams).filter;
  const filter=eventFilters.includes(selected as EventFilter) ? selected as EventFilter : "all";
  const events=filterEvents(allEvents,filter);
  return <WorkspaceShell name={profile.full_name} active="events">
    <p className="eyebrow text-primary">Thoughtful giving, all year round</p>
    <h1>My Events</h1>
    <p className="workspace-intro">{profile.full_name ? `Welcome back, ${profile.full_name}.` : "Welcome to your workspace."} A place for the people and occasions that matter.</p>
    <nav aria-label="Event filters" className="event-filters">{eventFilters.map(value=><Link key={value} href={value==="all" ? "/dashboard" : `/dashboard?filter=${value}`} aria-current={filter===value ? "page" : undefined}>{({all:"All events",organising:"Organising",participating:"Participating",drafts:"Drafts"})[value]}</Link>)}</nav>
    {events.length ? <><div className="workspace-actions"><Link href="/create" className="button button-primary">Create a gift exchange</Link><Link href="/join" className="button button-secondary">Join an event</Link></div><div className="event-list">{events.map(event => <article key={event.id} className="workspace-card event-card"><p className="eyebrow text-primary">{event.theme === "christmas" ? "Christmas" : "Classic"} · {event.status.replaceAll("_"," ")}</p><h2>{event.name || "Untitled draft"}</h2><p className="event-role">{roleText(event)}</p>{event.participant_outcome&&<p>{event.participant_outcome}</p>}<p className="text-muted">{event.exchange_date ? `Exchange date: ${event.exchange_date}` : "Exchange date not set"}</p><Link className="button button-secondary" href={event.status === "draft" && event.viewer_is_organiser ? `/create/${event.id}` : !event.viewer_is_organiser&&event.participant_access ? `/events/${event.id}/participant` : `/events/${event.id}`}>{event.status === "draft" ? "Resume draft" : event.status === "cancelled" ? "View cancelled event" : "View event summary"}</Link></article>)}</div><p className="supporting text-muted">Events are ordered by creation date, newest first, then event ID. Each exchange appears once in All events.</p></> : <div className="workspace-card events-empty">
      <div className="empty-icon"><Gift size={40} strokeWidth={1.5} aria-hidden="true" /></div>
      <h2>{allEvents.length ? "No events in this view" : "Your next thoughtful tradition starts here"}</h2>
      <p className="text-muted">Your gift exchanges will appear here. Create an exchange and save a draft whenever you’re ready.</p>
      <div className="workspace-actions"><Link href="/create" className="button button-primary">Create a gift exchange</Link><Link href="/join" className="button button-secondary">Join an event</Link></div>
      <p className="supporting text-muted">Join through an invitation using verified email. Phone invitation claiming is not available yet.</p>
    </div>}
    {!profile.full_name?.trim() && <div className="workspace-card completion-prompt">
      <UserRound size={24} aria-hidden="true" className="text-primary" />
      <div><h2>Make this space yours</h2><p className="text-muted">Add your name to complete your basic account profile. Gift preferences come later, for each event.</p><Link href="/account/profile" className="nav-link text-primary">Complete your profile <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
    </div>}
  </WorkspaceShell>;
}
