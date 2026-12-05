"use client";
import Link from "next/link";
import {useRef,useState,type FormEvent} from "react";
import {budgetText,exchangeText} from "@/features/events/model";
import {RegistrationAction} from "./action-dialog";
import {participantName,registrationLabel,type JoinContext,type Registration} from "./model";
export function RegistrationOutcome({registration}:{registration:Registration}) {
  const status=registrationLabel(registration);
  if(registration.event.status==="cancelled")return <section className="workspace-card"><h2>Event cancelled</h2><p>Your registration outcome is preserved as history. The exchange is no longer operating.</p><Link className="button button-secondary" href={`/events/${registration.event.id}/participant`}>View registration history</Link></section>;
  return <section className="workspace-card registration-outcome"><h2>{status==="Registered" ? "Registration confirmed" : status}</h2><p>{status==="Registered" ? "Your participant place is confirmed. No draw or notification has been sent." : status==="Pending approval" ? "Your request is saved. It does not reserve a place; the organiser will decide." : "Your historical outcome is preserved. Automatic rejoining and reinstatement are not available."}</p><Link className="button button-primary" href={`/events/${registration.event.id}/participant`}>Open participant workspace</Link></section>;
}
export function ParticipantOnboarding({context,contextId,profileName}:{context:JoinContext;contextId:string;profileName:string|null}) {
  const [name,setName]=useState(profileName||""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[conflict,setConflict]=useState(false),[result,setResult]=useState<Registration|null>(context.registration||null);
  const pending=useRef(false),payload=useRef<Record<string,unknown>|null>(null),[uncertain,setUncertain]=useState(false);
  if(result)return <RegistrationOutcome registration={result}/>;
  const messages:Record<string,[string,string]>={
    phone_unavailable:["Phone verification unavailable","Email verification does not prove ownership of the intended phone number. Phone invitation claiming and formal decline are unavailable until secure phone verification is added. No membership has been created."],
    identity_mismatch:["This invitation needs a different verified identity","The current verified email cannot claim or decline this personal invitation. No target address or account information is disclosed. Sign out and return to this continuation with the intended verified account."],
    verification_required:["Verified email required","Verify your current account email before responding."],
    full:["This event is full","No place is reserved and no request or claim has been created. There is no automatic waitlist."],
    closed:["Registration is closed","This event is not currently accepting new registrations or requests. No registration has been made."],
    expired:["This invitation has expired","Ask the organiser for a current invitation."],revoked:["This invitation has been revoked","Ask the organiser for a current invitation."],
    declined:["Invitation declined","Your earlier decline is recorded. No membership was created. Reinstatement is deferred."],
    organiser_settings:["You organise this exchange","Use organiser participation settings to change your gifting role; ownership is preserved."],
  };
  if(context.state!=="ready"||!context.event){const [title,detail]=messages[context.state]||["Invitation unavailable","This invitation cannot be used by this account right now. Reopen the original link or check My Events for a saved outcome."];return <section className="workspace-card"><h2>{title}</h2><p>{detail}</p>{context.state==="organiser_settings"&&context.event_id&&<Link className="button button-secondary" href={`/events/${context.event_id}/settings`}>Organiser participation settings</Link>}<Link href="/dashboard" className="nav-link">My Events</Link></section>;}
  const event=context.event,approval=event.registration_mode==="approval_required"&&!context.individual;
  async function submit(e:FormEvent){
    e.preventDefault();if(pending.current||!confirmed||conflict)return;
    const checked=participantName(name);if(!checked){setError("Enter a meaningful display name of 1–200 characters without control characters.");return;}
    pending.current=true;setBusy(true);setError("");
    const body=uncertain&&payload.current ? payload.current : {context_id:contextId,display_name:checked,expected_version:context.event_version,confirmed:true};payload.current=body;
    try{
      const response=await fetch("/api/v1/join/accept",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.success){setConflict(response.status===409);setUncertain(response.status>=500);setError(data?.error?.message||"We could not confirm registration. Retry or reload your saved outcome.");return;}
      setResult(data.data);
    }catch{setUncertain(true);setError("We could not confirm registration. Retry the same submission or reload to recover its actual outcome.");}
    finally{pending.current=false;setBusy(false);}
  }
  return <><section className="workspace-card"><h2>{event.name}</h2><p>{budgetText(event)}</p><p>{exchangeText(event)}</p><p>{approval ? "General registration requires organiser approval. Pending requests reserve no place." : context.individual ? "Your verified personal email invitation represents prior organiser selection, so no additional approval is required." : "Open registration confirms a place when capacity is available."}</p></section>
    <form className="workspace-card invitation-form" onSubmit={submit} aria-labelledby="participant-onboarding-heading"><h2 id="participant-onboarding-heading">Participant onboarding</h2><label htmlFor="participant-name">Participant display name</label><input id="participant-name" value={name} required maxLength={200} autoComplete="name" disabled={busy||uncertain||conflict} onChange={e=>setName(e.target.value)} aria-describedby="participant-name-help"/><p id="participant-name-help" className="supporting text-muted">Shown in this exchange. Your global account profile will not change.</p>
      <p>Respect the gift budget and exchange arrangements. A gifting profile will be required before a draw; that feature is not available yet. A draw needs at least three eligible participants, but you can register before the group reaches three.</p><p>Voluntary withdrawal is allowed only before the first draw. Joining does not grant notification consent or require WhatsApp.</p>
      <label className="confirmation-check"><input type="checkbox" checked={confirmed} disabled={busy||uncertain||conflict} onChange={e=>setConfirmed(e.target.checked)}/>I understand the participation expectations and want to {approval ? "request approval" : "register"}.</label>
      {error&&<p role="alert" className="form-error">{error}</p>}<div role="status">{busy ? "Saving registration…" : ""}</div>
      <button className="button button-primary" disabled={!confirmed||busy||conflict}>{busy ? "Saving…" : uncertain ? "Retry same submission" : approval ? "Request approval" : "Confirm registration"}</button>{conflict&&<button type="button" className="button button-secondary" onClick={()=>window.location.reload()}>Reload saved outcome</button>}
    </form>{context.individual ? <RegistrationAction label="Decline invitation" title="Decline this personal invitation?" description="This records a formal decline for your verified intended identity. It creates no membership or participant place." path="/api/v1/join/decline" body={{context_id:contextId}}/> : <Link className="button button-secondary" href="/join">Leave invitation</Link>}
  </>;
}
