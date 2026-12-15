import Link from "next/link";
import {requireParticipant} from "@/features/registration/server";
import {ParticipantShell} from "@/features/registration/participant-shell";
import {RegistrationAction,RefreshOutcome} from "@/features/registration/action-dialog";
import {registrationLabel} from "@/features/registration/model";
import {budgetText,exchangeText} from "@/features/events/model";
import {RejoiningForm} from "@/features/membership/rejoining-form";
import {ownGiftProfile} from "@/features/gifting/server";
import {giftingIsAvailable,giftStatus} from "@/features/gifting/model";
import {GiftProfileStatus} from "@/features/gifting/profile-status";
import {myAssignment} from "@/features/draw/server";
export const metadata={title:"Participant home"};
export default async function ParticipantHome({params}:{params:Promise<{eventId:string}>}){
  const {eventId}=await params,{registration,events}=await requireParticipant(eventId),{event,membership:m}=registration;
  const status=registrationLabel(registration),accepted=status==="Registered",canWithdraw=["registration_open","registration_closed"].includes(event.status)&&m.membership_status==="accepted"&&m.approval_status!=="rejected";
  const giftingAvailable=giftingIsAvailable(registration),gifting=giftingAvailable?await ownGiftProfile(eventId).catch(()=>null):null;
  const assignment=event.status==="draw_completed"?await myAssignment(eventId,false).catch(()=>null):null;
  return <ParticipantShell registration={registration} events={events}><h1>Participant home</h1><section className="workspace-card"><h2>{event.status==="cancelled" ? "Event cancelled" : status}</h2><p>Display name: {m.display_name||"Name not supplied"}</p>{event.status==="cancelled"&&<p>This event is cancelled. Your saved outcome remains available as history. Membership outcome: {status}.</p>}
    <p>{event.status==="cancelled" ? "The exchange is no longer operating. Registration is retained only as history; no further participation action is available." : event.status==="draw_completed"?"The draw has completed. Registration and ordinary withdrawal are permanently locked. Open Gifting to check your own assignment.":accepted ? "Your participant place is reserved. Registration, gifting confirmation and account eligibility are separate requirements. Your gifting status is shown below; no assignment or full draw eligibility is guaranteed." : status==="Pending approval" ? "Your request is saved and awaits the organiser. It reserves no place. The organiser may review existing requests after applications close, before a draw." : "This is a limited historical registration outcome. Rejoining requires fresh organiser authorisation and your explicit acceptance; an ordinary invitation cannot automatically reinstate you."}</p>
    {registration.request&&<p>{registration.request.is_current===false ? "Historical request" : "Request"} outcome: {registration.request.status}. Submitted {new Date(registration.request.requested_at).toISOString()}.</p>}
    <RefreshOutcome/>
  </section><section className="workspace-card"><h2>Your exchange</h2><p>{event.name}</p><p>{budgetText(event)}</p><p>{exchangeText(event)}</p>{event.description&&<p className="preview-description">{event.description}</p>}
    {accepted&&<><p>Exchange type: {event.exchange_type}</p>{event.location&&<p className="private-reason">Arrangements: {event.location}</p>}{event.instructions&&<p className="private-reason">Instructions: {event.instructions}</p>}</>}
  </section>
  {giftingAvailable&&<GiftProfileStatus key={`${eventId}:${registration.membership.id}`} eventId={eventId} initial={gifting?giftStatus(gifting):null}/>}
  {assignment&&["ready","revealed"].includes(assignment.state)&&<section className="workspace-card"><h2>{assignment.state==="revealed"?"Your recipient is saved":"Your recipient is ready to reveal"}</h2><p>Your own confidential assignment is available in Gifting. No recipient identity is included on this Home page.</p><Link className="button button-primary" prefetch={false} href={`/events/${eventId}/participant/gifting`}>{assignment.state==="revealed"?"View my recipient":"Open Gifting to reveal"}</Link></section>}
  {canWithdraw&&(registration.is_organiser ? <Link className="button button-secondary" href={`/events/${eventId}/settings`}>Change organiser participation in settings</Link> : <RegistrationAction label="Withdraw participation" title="Withdraw from this exchange?" description="Your place or pending request will be released. History stays saved. Rejoining requires organiser authorisation and another explicit acceptance; withdrawal is prohibited after the first draw." path={`/api/v1/members/${m.id}/withdraw`} body={{expected_version:m.version,expected_event_version:registration.event_version}}/>)}
  {event.status!=="cancelled"&&<RejoiningForm registration={registration}/>}
  {!!registration.history?.length&&<section className="workspace-card"><h2>Your registration history</h2>{registration.history.map(entry=><p key={entry.round}>Round {entry.round}: {entry.membership_status} · {entry.approval_status.replaceAll("_"," ")}. Recorded {entry.recorded_at}.</p>)}</section>}
  <p className="supporting text-muted">Profile contains your private event-specific gift ideas. Gifting provides your personal recipient reveal after the draw. Chats, gift-preparation progress and external notifications are upcoming. After your personal reveal, Gifting contains your authorised recipient preferences. Your global account profile is separate.</p></ParticipantShell>;
}
