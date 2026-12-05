import Link from "next/link";
import {Gift,Home,Heart,MessageCircle,UserRound} from "lucide-react";
import type {ReactNode} from "react";
import {SignOut} from "@/features/auth/sign-out";
import {registrationLabel,type Registration} from "./model";
export function ParticipantShell({registration,events,active="home",children}:{registration:Registration;events:Registration[];active?:string;children:ReactNode}) {
  const {event}=registration;
  return <div className="event-workspace page-width"><header className="workspace-header"><Link className="wordmark" href="/dashboard"><Gift size={28} aria-hidden="true"/>AnyGift</Link><Link className="nav-link" href="/account/profile">Global account profile</Link></header><div className="event-identity"><Link href="/dashboard" className="nav-link">My Events</Link><div><p className="event-identity-name">{event.name}</p><p className="supporting">Participant workspace · {registrationLabel(registration)} · {event.status.replaceAll("_"," ")}</p></div>
    {registration.is_organiser&&<Link className="button button-secondary" href={`/events/${event.id}`}>Switch to organiser workspace</Link>}
    {events.length>1&&<details><summary>Switch event</summary><nav aria-label="Switch participant event">{events.filter(r=>r.event.id!==event.id).map(r=><Link className="nav-link" key={r.event.id} href={`/events/${r.event.id}/participant`}>{r.event.name} · {registrationLabel(r)}</Link>)}</nav></details>}</div>
    <div className="event-workspace-grid"><aside className="event-sidebar"><nav className="participant-nav" aria-label="Participant navigation">{[{key:"home",path:"",label:"Home",icon:Home},{key:"gifting",path:"/gifting",label:"Gifting",icon:Heart},{key:"chats",path:"/chats",label:"Chats",icon:MessageCircle},{key:"profile",path:"/profile",label:"Profile",icon:UserRound}].map(({key,path,label,icon:Icon})=><Link key={key} href={`/events/${event.id}/participant${path}`} prefetch={false} className="event-nav-link" aria-current={active===key ? "page" : undefined}><Icon size={20} aria-hidden="true"/>{label}</Link>)}</nav><SignOut/></aside><section id="workspace-content" tabIndex={-1} className="workspace-content">{children}</section></div></div>;
}
