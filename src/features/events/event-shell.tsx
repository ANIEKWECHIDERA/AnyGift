import Link from "next/link";
import { Gift, LayoutDashboard, UsersRound, Shuffle, Bell, Ellipsis, UserRound, Settings, ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { SignOut } from "@/features/auth/sign-out";
import { roleText, type EventView } from "./management-model";
export type EventSection = "overview" | "people" | "draw" | "updates" | "settings";
export function EventShell({event,events,active,children}: {event:EventView;events:EventView[];active:EventSection;children:ReactNode}) {
  const links = [{key:"overview",path:"",label:"Overview",icon:LayoutDashboard},{key:"people",path:"/people",label:"People",icon:UsersRound},
    {key:"draw",path:"/draw",label:"Draw",icon:Shuffle},{key:"updates",path:"/updates",label:"Updates",icon:Bell},{key:"settings",path:"/settings",label:"More",icon:Ellipsis}];
  return <div className="event-workspace page-width">
    <header className="workspace-header"><Link href="/dashboard" className="wordmark" aria-label="AnyGift workspace"><Gift size={28} aria-hidden="true"/>AnyGift</Link>
      <nav aria-label="Your account" className="event-account-links"><Link href="/account/profile" aria-label="My Profile" className="nav-link"><UserRound size={20} aria-hidden="true"/><span>Profile</span></Link><Link href="/account/settings" aria-label="Account settings" className="nav-link"><Settings size={20} aria-hidden="true"/><span>Account</span></Link></nav>
    </header>
    <div className="event-identity"><Link href="/dashboard" className="nav-link"><ArrowLeft size={16} aria-hidden="true"/>My Events</Link><div><p className="event-identity-name">{event.name || "Untitled draft"}</p><p className="supporting text-muted">{event.theme === "christmas" ? "Christmas" : "Classic"} · {event.status.replaceAll("_"," ")} · <strong>{roleText(event)}</strong></p></div>
      {event.viewer_is_participant&&<Link className="button button-secondary" href={`/events/${event.id}/participant`}>{event.viewer_is_organiser ? "Switch to participant workspace" : "Participant workspace"}</Link>}
      {events.length>1 && <details className="event-switcher"><summary>Switch event</summary><nav aria-label="Switch event">{events.filter(value=>value.id!==event.id).map(value=><Link key={value.id} href={value.status === "draft" && value.viewer_is_organiser ? `/create/${value.id}` : `/events/${value.id}`}>{value.name || "Untitled draft"}<span className="supporting text-muted">{roleText(value)} · {value.status.replaceAll("_"," ")}</span></Link>)}</nav></details>}
    </div>
    <div className="event-workspace-grid"><aside className="event-sidebar">
      <nav aria-label="Event navigation" className="event-nav">{links.filter(link=>event.viewer_is_organiser || link.key === "overview").map(({key,path,label,icon:Icon})=><Link key={key} href={`/events/${event.id}${path}`} prefetch={false} className="event-nav-link" aria-current={active===key ? "page" : undefined}><Icon size={20} aria-hidden="true"/><span>{label}</span></Link>)}</nav>
      <div className="workspace-signout"><SignOut/></div>
    </aside><section id="workspace-content" tabIndex={-1} className="workspace-content">{children}</section></div>
  </div>;
}
export function Capacity({event}: {event:EventView}) {
  return <section className="workspace-card capacity-card" aria-labelledby="capacity-heading"><h2 id="capacity-heading">Participant capacity</h2><p><strong>{event.occupied_places}</strong> occupied · <strong>{event.available_places}</strong> available · {event.participant_limit} maximum</p>
    <progress value={event.occupied_places} max={event.participant_limit} aria-label={`${event.occupied_places} of ${event.participant_limit} participant places occupied`}/>
    <p className="supporting text-muted">{event.organiser_participates ? "Your participant place is included." : "As an organiser only, you do not occupy a participant place."} Pending, rejected, withdrawn and removed memberships do not occupy places.</p>
  </section>;
}
