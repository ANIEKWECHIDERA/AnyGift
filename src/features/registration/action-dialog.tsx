"use client";
import {useEffect,useRef,useState} from "react";
export function RefreshOutcome(){return <button type="button" className="button button-secondary" onClick={()=>window.location.reload()}>Refresh registration status</button>;}
export const membershipNoticeKey="anygift.membership-notice";
export function RegistrationAction({label,title,description,path,body,notes=false,requiredNote=false,noteField="note",idempotent=false,successMessage}: {label:string;title:string;description:string;path:string;body:Record<string,unknown>;notes?:boolean;requiredNote?:boolean;noteField?:string;idempotent?:boolean;successMessage?:string}) {
  const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),dismiss=useRef<HTMLButtonElement>(null),pending=useRef(false),lastBody=useRef<Record<string,unknown>|null>(null);
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[note,setNote]=useState(""),[error,setError]=useState(""),[conflict,setConflict]=useState(false),[uncertain,setUncertain]=useState(false);
  const requestKey=useRef("");
  useEffect(()=>{if(open){dialog.current?.showModal();dismiss.current?.focus();}},[open]);
  function close(){if(pending.current)return;dialog.current?.close();setOpen(false);trigger.current?.focus();}
  async function submit(){
    if(pending.current||!confirmed||conflict)return;
    if(requiredNote&&!note.trim()){setError("An internal removal reason is required.");return;}
    pending.current=true;setBusy(true);setError("");
    const payload=uncertain&&lastBody.current ? lastBody.current : {...body,confirmed:true,...(notes ? {[noteField]:note} : {}),...(idempotent ? {request_id:requestKey.current} : {})};lastBody.current=payload;
    try{
      const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store"});const result=await response.json().catch(()=>null);
      if(!response.ok||!result?.success){setConflict(response.status===409);setUncertain(response.status>=500);setError(result?.error?.message||"The result is unconfirmed. Retry the same action or reload the saved outcome.");return;}
      if(successMessage)try{sessionStorage.setItem(membershipNoticeKey,successMessage);}catch{/* The persisted status remains authoritative. */}
      window.location.reload();
    }catch{setUncertain(true);setError("The result is unconfirmed. Retry the same action or reload your saved outcome.");}
    finally{pending.current=false;setBusy(false);}
  }
  return <><button className="button button-secondary" ref={trigger} onClick={()=>{requestKey.current=crypto.randomUUID();setConfirmed(false);setNote("");setError("");setConflict(false);setUncertain(false);setOpen(true);}}>{label}</button><dialog className="event-dialog" ref={dialog} aria-label={title} onCancel={e=>{e.preventDefault();close();}}><h2>{title}</h2><p>{description}</p>
    {notes&&<><label>{requiredNote ? "Internal removal reason" : "Internal review note (optional)"}<textarea value={note} maxLength={1000} required={requiredNote} disabled={busy||uncertain||conflict} onChange={e=>setNote(e.target.value)}/></label><p className="supporting text-muted">Only the controlling organiser can read this note. It is not sent to the participant.</p></>}
    <label className="confirmation-check"><input type="checkbox" checked={confirmed} disabled={busy||uncertain||conflict} onChange={e=>setConfirmed(e.target.checked)}/>I confirm this action.</label>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {conflict&&<button className="button button-secondary" onClick={()=>window.location.reload()}>Reload saved outcome</button>}
    <div className="invitation-actions"><button ref={dismiss} className="button button-secondary" disabled={busy} onClick={close}>Keep unchanged</button><button className="button button-primary" disabled={busy||!confirmed||conflict} onClick={()=>void submit()}>{busy ? "Saving…" : uncertain ? "Retry same action" : `Confirm ${label.toLowerCase()}`}</button></div>
  </dialog></>;
}
