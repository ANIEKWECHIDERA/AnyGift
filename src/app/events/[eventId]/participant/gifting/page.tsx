import {requireParticipant} from "@/features/registration/server";
import {ParticipantShell} from "@/features/registration/participant-shell";
import {myAssignment} from "@/features/draw/server";
import {RevealWorkspace} from "@/features/draw/reveal-workspace";
export const metadata={title:"Gifting"};
export default async function ParticipantGiftingPage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{registration,events}=await requireParticipant(eventId,"gifting");
 const assignment=await myAssignment(eventId).catch(()=>null);
 return <ParticipantShell registration={registration} events={events} active="gifting"><h1>Gifting</h1><RevealWorkspace key={`${eventId}:${registration.membership.id}`} eventId={eventId} initial={assignment} event={registration.event}/></ParticipantShell>;
}
