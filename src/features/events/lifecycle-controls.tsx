"use client";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cancellationReason, type EventView } from "./management-model";
type Action = "close" | "reopen" | "cancel";
const labels = {close:"Close registration",reopen:"Reopen registration",cancel:"Cancel event"};
export function LifecycleControls({event}: {event:EventView}) {
  const router = useRouter(), dialog = useRef<HTMLDialogElement>(null), dismiss = useRef<HTMLButtonElement>(null), trigger = useRef<HTMLButtonElement | null>(null), pending = useRef(false);
  const [action,setAction] = useState<Action | null>(null), [reason,setReason] = useState(""), [confirmed,setConfirmed] = useState(false);
  const [busy,setBusy] = useState(false), [message,setMessage] = useState(""), [conflict,setConflict] = useState(false);
  const [notice,setNotice] = useState("");
  useEffect(()=>{ if(action){dialog.current?.showModal();dismiss.current?.focus();} },[action]);
  function open(value:Action,e:MouseEvent<HTMLButtonElement>) { trigger.current=e.currentTarget;setReason("");setConfirmed(false);setMessage("");setNotice("");setConflict(false);setAction(value); }
  function close() { if(pending.current)return;dialog.current?.close();setAction(null);trigger.current?.focus(); }
  async function submit() {
    if(pending.current || !action || conflict)return;
    const normalized=cancellationReason(reason);
    if(action==="cancel" && (!confirmed || normalized===undefined || (event.status!=="draft" && !normalized))) {setMessage("Confirm cancellation and provide a valid reason of 1–1,000 characters for a published event.");return;}
    pending.current=true;setBusy(true);setMessage("");
    try {
      const path=action==="cancel" ? "cancel" : `${action === "close" ? "close" : "reopen"}-registration`;
      const response=await fetch(`/api/v1/events/${event.id}/${path}`,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({expected_version:event.version,confirmed:true,...(action==="cancel" ? {reason:normalized} : {})})});
      const result=await response.json().catch(()=>null);
      if(!response.ok || !result?.success){setConflict(response.status===409);setMessage(response.status===400 ? "This action could not be completed. For reopening, correct or remove expired dates and the registration deadline in More, then try again." : result?.error?.message || "We could not confirm this action. Retry or reload the saved event.");return;}
      setNotice(action==="cancel" ? "Event cancelled. Existing memberships are preserved." : action==="close" ? "Registration closed. Memberships are unchanged." : "Registration reopened. Current availability appears above.");
      dialog.current?.close();setAction(null);trigger.current?.focus();router.refresh();
    } catch {setMessage("We could not confirm this action. Retry with the same details or reload the saved event.");}
    finally {pending.current=false;setBusy(false);}
  }
  if(!event.viewer_is_organiser || !["draft","registration_open","registration_closed"].includes(event.status))return notice ? <p role="status" className="save-feedback">{notice}</p> : null;
  const expired=!!event.registration_deadline && Date.parse(event.registration_deadline)<=Date.parse(event.server_now);
  return <section className="workspace-card lifecycle-controls"><h2>Manage event</h2><p className="text-muted">These actions preserve memberships and never start a draw or send notifications.</p>
    {expired && event.status==="registration_closed" && <p className="wizard-note">The registration deadline has passed. Correct or remove it in <Link href={`/events/${event.id}/settings`} className="text-button">More</Link> before reopening.</p>}
    <div className="workspace-actions">{event.status==="registration_open" && <button type="button" className="button button-secondary" onClick={e=>open("close",e)}>Close registration</button>}
      {event.status==="registration_closed" && <button type="button" className="button button-secondary" onClick={e=>open("reopen",e)}>Reopen registration</button>}
      <button type="button" className="button button-secondary" onClick={e=>open("cancel",e)}>Cancel event</button></div>
    <dialog ref={dialog} className="event-dialog" aria-labelledby="management-title" aria-describedby="management-description" onCancel={e=>{e.preventDefault();close();}}>
      <form method="dialog" onSubmit={e=>{e.preventDefault();void submit();}} aria-busy={busy}>
        <h2 id="management-title">{action ? labels[action] : "Manage event"}?</h2><p className="event-dialog-name">{event.name || "Untitled draft"}</p>
        <p id="management-description">{action==="cancel" ? "Cancellation is permanent in this milestone. The event and memberships remain as read-only history. No notifications will be sent." : action==="close" ? "Stop registration availability without changing memberships or starting a draw." : "Reopen registration only if this pre-draw event has valid dates and deadline. Existing memberships remain unchanged."}</p>
        {action==="cancel" && <><div className="auth-field"><label htmlFor="cancellation-reason">Confidential cancellation reason{event.status==="draft" ? " (optional)" : ""}</label><textarea id="cancellation-reason" value={reason} onChange={e=>setReason(e.target.value)} maxLength={2000} rows={3} disabled={busy} aria-describedby="cancellation-help"/><p id="cancellation-help" className="supporting text-muted">Up to 1,000 characters. Only the controlling organiser can read this note. It is not a participant-facing message.</p></div><label className="confirmation-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>I understand this will cancel this event.</label></>}
        {message && <p role="alert" className="save-feedback">{message}</p>}
        {conflict && <button type="button" className="text-button" onClick={()=>window.location.reload()}>Reload saved event</button>}
        <div className="workspace-actions"><button type="button" ref={dismiss} className="button button-secondary" onClick={close} disabled={busy}>Keep event unchanged</button>
          <button type="submit" className="button button-primary" disabled={busy || conflict}>{busy ? "Please wait…" : action==="cancel" ? "Confirm cancellation" : action==="close" ? "Confirm close registration" : "Confirm reopen registration"}</button></div>
      </form>
    </dialog>
    {notice && <p role="status" className="save-feedback">{notice}</p>}
  </section>;
}
