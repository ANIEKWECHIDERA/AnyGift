import Link from "next/link";
import { Gift, ArrowUpRight, UserRound } from "lucide-react";
import { requireActive } from "@/features/auth/account";
import { WorkspaceShell } from "@/features/account/workspace-shell";
import { ownedEvents } from "@/features/events/server";

export const metadata = { title: "My Events" };
export default async function Dashboard() {
  const { profile } = await requireActive("/dashboard");
  const events = await ownedEvents();
  return <WorkspaceShell name={profile.full_name} active="events">
    <p className="eyebrow text-primary">Thoughtful giving, all year round</p>
    <h1>My Events</h1>
    <p className="workspace-intro">{profile.full_name ? `Welcome back, ${profile.full_name}.` : "Welcome to your workspace."} A place for the people and occasions that matter.</p>
    {events.length ? <><div className="workspace-actions"><Link href="/create" className="button button-primary">Create a gift exchange</Link><Link href="/join" className="button button-secondary">Join an event</Link></div><div className="event-list">{events.map(event => <article key={event.id} className="workspace-card event-card"><p className="eyebrow text-primary">{event.theme === "christmas" ? "Christmas" : "Classic"} · {event.status.replaceAll("_"," ")}</p><h2>{event.name || "Untitled draft"}</h2><p className="text-muted">{event.exchange_date ? `Exchange date: ${event.exchange_date}` : "Exchange date not set"}</p><Link className="button button-secondary" href={event.status === "draft" ? `/create/${event.id}` : `/events/${event.id}`}>{event.status === "draft" ? "Resume draft" : "View event summary"}</Link></article>)}</div><p className="supporting text-muted">Showing events you organise. More My Events features will follow in a later milestone.</p></> : <div className="workspace-card events-empty">
      <div className="empty-icon"><Gift size={40} strokeWidth={1.5} aria-hidden="true" /></div>
      <h2>Your next thoughtful tradition starts here</h2>
      <p className="text-muted">Your gift exchanges will appear here. Create an exchange and save a draft whenever you’re ready.</p>
      <div className="workspace-actions"><Link href="/create" className="button button-primary">Create a gift exchange</Link><Link href="/join" className="button button-secondary">Join an event</Link></div>
      <p className="supporting text-muted">Joining an event remains a clearly labelled preview.</p>
    </div>}
    {!profile.full_name?.trim() && <div className="workspace-card completion-prompt">
      <UserRound size={24} aria-hidden="true" className="text-primary" />
      <div><h2>Make this space yours</h2><p className="text-muted">Add your name to complete your basic account profile. Gift preferences come later, for each event.</p><Link href="/account/profile" className="nav-link text-primary">Complete your profile <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
    </div>}
  </WorkspaceShell>;
}
