"use client";
import {useRef,useState,type FormEvent} from "react";
import {participantName,type Registration} from "@/features/registration/model";
export function RejoiningForm({registration}:{registration:Registration}){
  const grant=registration.rejoining,pending=useRef(false),last=useRef<Record<string,unknown>|null>(null);
  const [name,setName]=useState(registration.membership.display_name||""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[uncertain,setUncertain]=useState(false),[conflict,setConflict]=useState(false);
  if(!grant)return null;
  if(grant.status!=="active"||grant.availability!=="available")return <section className="workspace-card"><h2>Rejoining opportunity</h2><p>Current availability: {grant.availability.replaceAll("_"," ")}. No place is reserved. Refresh later or contact the organiser; attempting acceptance when full does not consume a valid opportunity.</p><p>Expires {grant.expires_at}.</p></section>;
  async function submit(e:FormEvent){
    e.preventDefault();if(pending.current||!confirmed||conflict)return;
    const valid=participantName(name);if(!valid){setError("Use a meaningful display name of 1–200 characters.");return;}
    pending.current=true;setBusy(true);setError("");
    const body=uncertain&&last.current ? last.current : {expected_version:registration.membership.version,expected_event_version:registration.event_version,display_name:valid,confirmed:true};last.current=body;
    try{
      const response=await fetch(`/api/v1/rejoining/${grant!.id}/accept`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});const result=await response.json().catch(()=>null);
      if(!response.ok||!result?.success){setConflict(response.status===409);setUncertain(response.status>=500);setError(result?.error?.message||"Acceptance is unconfirmed. Retry or reload the saved outcome.");return;}
      window.location.reload();
    }catch{setUncertain(true);setError("Acceptance is unconfirmed. Retry the same submission or reload your actual saved outcome.");}
    finally{pending.current=false;setBusy(false);}
  }
  return <form className="workspace-card invitation-form rejoining-form" onSubmit={submit} aria-labelledby="rejoin-heading"><h2 id="rejoin-heading">You’re authorised to rejoin</h2><p>The organiser has approved another attempt for this account. You decide whether to accept. A place is reserved only after acceptance succeeds; previous registration decisions remain in history.</p><p>Valid until {grant.expires_at}. Registration must remain open with available capacity.</p>
    <label htmlFor="rejoining-name">Participant display name</label><input id="rejoining-name" value={name} maxLength={200} required disabled={busy||uncertain||conflict} onChange={e=>setName(e.target.value)}/>
    <label className="confirmation-check"><input type="checkbox" checked={confirmed} disabled={busy||uncertain||conflict} onChange={e=>setConfirmed(e.target.checked)}/>I want to rejoin this exchange.</label>
    {error&&<p role="alert" className="form-error">{error}</p>}<p role="status">{busy ? "Saving acceptance…" : ""}</p><button className="button button-primary" disabled={busy||!confirmed||conflict}>{busy ? "Saving…" : uncertain ? "Retry same acceptance" : "Accept rejoining opportunity"}</button>{conflict&&<button type="button" className="button button-secondary" onClick={()=>window.location.reload()}>Reload saved outcome</button>}
  </form>;
}
