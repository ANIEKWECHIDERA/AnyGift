import Link from "next/link";
import {randomUUID} from "node:crypto";
import {Suspense} from "react";
import {requireEventPage} from "@/features/events/server";
import {EventShell} from "@/features/events/event-shell";
import {eventReadiness} from "@/features/gifting/readiness-server";
import {ReadinessPanel} from "@/features/gifting/readiness-panel";
import {matchingConfiguration} from "@/features/matching/server";
import {MatchingWorkspace} from "@/features/matching/workspace";
import {DrawInitiation,DrawCompletion} from "@/features/draw/initiation";
import {organiserDrawReceipt} from "@/features/draw/server";
import {drawAuthorityConfigured} from "@/features/draw/provenance";
import {AdministrativeDisclosure} from "@/features/draw/disclosure-workspace";
import {disclosureConfigured} from "@/features/draw/disclosure-provenance";
export const metadata={title:"Draw"};
async function AuthorisedReadiness({eventId,name}:{eventId:string;name:string}){
 const readiness=await eventReadiness(eventId).catch(()=>null);
 return <><ReadinessPanel key={`${eventId}:${readiness?.measured_at??"unavailable"}`} eventId={eventId} initial={readiness}/><DrawInitiation key={`${eventId}:${readiness?.event_version}`} eventId={eventId} name={name} version={readiness?.event_version??0} count={readiness?.registered_count??0} ready={!!readiness?.preliminary_ready} configured={drawAuthorityConfigured()}/></>;
}
async function AuthorisedMatching({eventId}:{eventId:string}){
 const configuration=await matchingConfiguration(eventId).catch(()=>null);
 return <MatchingWorkspace eventId={eventId} initial={configuration}/>;
}
export default async function DrawPage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{event,events}=await requireEventPage(eventId,"draw",true);
 const receipt=event.status==="draw_completed"?await organiserDrawReceipt(eventId).catch(()=>null):null;
 return <EventShell event={event} events={events} active="draw"><h1>Draw readiness</h1><p className="workspace-intro">{event.name||"Untitled draft"} · Review the full roster before deliberately initiating a confidential draw.</p>{event.status==="draft"?<section className="workspace-card"><h2>Publish your draft first</h2><p>Drafts stay in the event creation workspace. Publication opens registration and does not start a draw.</p><Link className="button button-primary" href={`/create/${eventId}`}>Resume draft</Link></section>:event.status==="draw_completed"?receipt?<><DrawCompletion receipt={receipt}/><AdministrativeDisclosure key={randomUUID()} eventId={eventId} configured={disclosureConfigured()}/></>:<section className="workspace-card"><h2>Draw history</h2><p>Operational receipt unavailable. No new draw can be initiated. Refresh to retrieve authorised completion information.</p></section>:<><Suspense fallback={<p role="status">Loading your authorised preliminary readiness snapshot…</p>}><AuthorisedReadiness eventId={eventId} name={event.name||"Untitled event"}/></Suspense><Suspense fallback={<p role="status">Loading your authorised matching settings…</p>}><AuthorisedMatching eventId={eventId}/></Suspense></>}</EventShell>;
}
