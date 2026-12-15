import {requireParticipant} from "@/features/registration/server";
import {ParticipantShell} from "@/features/registration/participant-shell";
import {ownGiftProfile} from "@/features/gifting/server";
import {giftingIsAvailable} from "@/features/gifting/model";
import {GiftEditor} from "@/features/gifting/editor";
import {GiftUnavailable} from "@/features/gifting/profile-status";
import {EventName} from "@/features/draw/event-name";
export const metadata={title:"Event-specific gifting profile"};
export default async function GiftingProfilePage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{registration,events}=await requireParticipant(eventId,"profile");
 const available=giftingIsAvailable(registration),initial=available?await ownGiftProfile(eventId).catch(()=>null):null;
 return <ParticipantShell registration={registration} events={events} active="profile"><h1>Gifting profile</h1>{available&&<EventName key={`${eventId}:${registration.membership.id}`} eventId={eventId} memberId={registration.membership.id} memberVersion={registration.membership.version} eventVersion={registration.event_version} initialName={registration.membership.display_name}/>}{available?<GiftEditor key={`${eventId}:${registration.membership.id}`} eventId={eventId} initial={initial} eventContext={{...registration.event,version:registration.event_version}}/>:<GiftUnavailable/>}</ParticipantShell>;
}
