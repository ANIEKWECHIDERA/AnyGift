import {requireParticipant} from "@/features/registration/server";
import {ParticipantShell} from "@/features/registration/participant-shell";
export const metadata={title:"Gifting"};
export default async function FutureParticipantPage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{registration,events}=await requireParticipant(eventId,"gifting");
 return <ParticipantShell registration={registration} events={events} active="gifting"><h1>Gifting</h1><section className="workspace-card"><h2>Not available yet</h2><p>This event-specific feature will arrive in a later milestone. No gifting readiness, assignments, conversations or notification counts are simulated. Your global account profile remains separate.</p></section></ParticipantShell>;
}
