import Link from "next/link";
import {Suspense} from "react";
import {requireEventPage} from "@/features/events/server";
import {EventShell} from "@/features/events/event-shell";
import {eventReadiness} from "@/features/gifting/readiness-server";
import {ReadinessPanel} from "@/features/gifting/readiness-panel";
import {matchingConfiguration} from "@/features/matching/server";
import {MatchingWorkspace} from "@/features/matching/workspace";
export const metadata={title:"Preliminary draw readiness"};
async function AuthorisedReadiness({eventId}:{eventId:string}){
 const readiness=await eventReadiness(eventId).catch(()=>null);
 return <ReadinessPanel key={`${eventId}:${readiness?.measured_at??"unavailable"}`} eventId={eventId} initial={readiness}/>;
}
async function AuthorisedMatching({eventId}:{eventId:string}){
 const configuration=await matchingConfiguration(eventId).catch(()=>null);
 return <MatchingWorkspace eventId={eventId} initial={configuration}/>;
}
export default async function DrawPage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{event,events}=await requireEventPage(eventId,"draw",true);
 return <EventShell event={event} events={events} active="draw"><h1>Draw readiness</h1><p className="workspace-intro">{event.name||"Untitled draft"} · Organiser preparation only. No draw or assignment can be initiated.</p>{event.status==="draft"?<section className="workspace-card"><h2>Publish your draft first</h2><p>Drafts stay in the event creation workspace. Publication opens registration and does not start a draw.</p><Link className="button button-primary" href={`/create/${eventId}`}>Resume draft</Link></section>:<><Suspense fallback={<p role="status">Loading your authorised preliminary readiness snapshot…</p>}><AuthorisedReadiness eventId={eventId}/></Suspense><Suspense fallback={<p role="status">Loading your authorised matching settings?</p>}><AuthorisedMatching eventId={eventId}/></Suspense></>}</EventShell>;
}
