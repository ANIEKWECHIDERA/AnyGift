"use client";
import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { Copy, Link2, Mail, MessageCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js/max";
import type { EventView } from "@/features/events/management-model";
import { deadlineText, uuid } from "@/features/events/model";
import { checkedInvitation, invitationMessage, mailtoUrl, normalizePhone, whatsappUrl, type Invitation, type Issuance } from "./model";

type Pending = {request_id:string;operation:"create"|"regenerate";source_id?:string};
type Action = {kind:"revoke"|"regenerate";invitation:Invitation};
export function InvitationManager({event,initial}: {event:EventView;initial:Invitation[]}) {
  const [records,setRecords]=useState(initial),[kind,setKind]=useState("general"),[name,setName]=useState(""),[contact,setContact]=useState("");
  const [country,setCountry]=useState<CountryCode>("NG"),[days,setDays]=useState(30),[channel,setChannel]=useState<Invitation["delivery_channel"]>("copy");
  const [fresh,setFresh]=useState<Issuance|null>(null),[busy,setBusy]=useState(false),[recovering,setRecovering]=useState(true),[uncertain,setUncertain]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState(""),[action,setAction]=useState<Action|null>(null),[confirmed,setConfirmed]=useState(false),[replacementDays,setReplacementDays]=useState(7);
  const [conflict,setConflict]=useState(false);
  const pending=useRef<Pending|null>(null),retry=useRef<{path:string;body:Record<string,unknown>}|null>(null),running=useRef(false);
  const dialog=useRef<HTMLDialogElement>(null),dismiss=useRef<HTMLButtonElement>(null),trigger=useRef<HTMLButtonElement|null>(null);
  const key=`anygift.invitation-request.${event.id}`;
  const available=event.registration_availability==="available";
  const countries=useMemo(()=>{
    const names=new Intl.DisplayNames(["en"],{type:"region"});
    return getCountries().map(code=>({code,label:`${names.of(code)} (+${getCountryCallingCode(code)})`})).sort((a,b)=>a.code==="NG" ? -1 : b.code==="NG" ? 1 : a.label.localeCompare(b.label));
  },[]);
  function clearPending() { pending.current=null;retry.current=null;try{sessionStorage.removeItem(key);}catch{/* No secret is stored. */}setUncertain(false); }
  async function readRecords(requestId?:string) {
    const response=await fetch(`/api/v1/events/${event.id}/invitations${requestId ? `?request_id=${requestId}` : ""}`,{cache:"no-store"});
    const result=await response.json();
    if(!response.ok || !result.success)throw new Error("Saved invitations could not be loaded. Please retry.");
    return result.data as Invitation[];
  }
  useEffect(()=>{
    let live=true;
    async function recover() {
      try {
        const saved=JSON.parse(sessionStorage.getItem(key)||"null") as Pending|null;
        if(saved && uuid(saved.request_id) && ["create","regenerate"].includes(saved.operation) && (!saved.source_id || uuid(saved.source_id))) {
          pending.current=saved;
          const found=await readRecords(saved.request_id);
          if(!live)return;
          if(found[0]){setFresh({invitation:found[0],link:null,replayed:true});clearPending();setRecords(await readRecords());setNotice("The earlier request was saved. Its original link cannot be recovered. Regenerate explicitly if you need a replacement.");}
          else setNotice(saved.operation==="create" ? "An earlier request is unconfirmed. Re-enter the same invitation details to retry its stable request identifier." : "An earlier replacement is unconfirmed. Retry Regenerate on the same invitation with the same validity.");
        }
      } catch {if(live)setError("Request recovery is unavailable. Reload before issuing another invitation.");}
      finally{if(live)setRecovering(false);}
    }
    void recover();return()=>{live=false;};
    // This owner-only component mounts anew per event; no contacts/secrets enter storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[key]);
  useEffect(()=>{if(action){dialog.current?.showModal();dismiss.current?.focus();}},[action]);
  function close() {if(running.current)return;dialog.current?.close();setAction(null);trigger.current?.focus();}
  function open(kind:Action["kind"],invitation:Invitation,e:MouseEvent<HTMLButtonElement>) {
    trigger.current=e.currentTarget;setConfirmed(false);setReplacementDays(invitation.invitation_type==="general" ? 30 : 7);setError("");setAction({kind,invitation});
  }
  async function perform(path:string,body:Record<string,unknown>,operation?:Pending["operation"],sourceId?:string) {
    if(running.current || recovering)return;
    if(operation){
      if(pending.current && (pending.current.operation!==operation || pending.current.source_id!==sourceId)){setError("Resolve the earlier unconfirmed request before starting another. Reload to check saved invitations.");return;}
      const saved=pending.current||{request_id:crypto.randomUUID(),operation,...(sourceId ? {source_id:sourceId} : {})};
      try{sessionStorage.setItem(key,JSON.stringify(saved));}catch{setError("Enable per-tab session storage so a lost response can be retried safely. No link or contact is stored there.");return;}
      pending.current=saved;body={...body,request_id:saved.request_id};
    }
    running.current=true;setBusy(true);setError("");setNotice("");
    retry.current={path,body};
    try {
      const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify(body)});
      const result=await response.json().catch(()=>null);
      if(!response.ok || !result?.success){
        if(response.status===409){setConflict(true);setUncertain(false);retry.current=null;}
        else if(response.status<500){clearPending();}else setUncertain(true);
        setError(result?.error?.message||"We could not confirm this action. Retry the same request or reload saved invitations.");return;
      }
      if(path.endsWith("/revoke")) {
        if(fresh?.invitation.id===result.data.id)setFresh(null);
        setRecords(current=>current.map(value=>value.id===result.data.id ? result.data : value));
        setNotice("Invitation revoked. Its link can no longer be used. Memberships are unchanged.");
      }else{
        const issued=result.data as Issuance;setFresh(issued);
        setRecords(current=>[issued.invitation,...current.filter(value=>value.id!==issued.invitation.id).map(value=>value.id===sourceId ? {...value,status:"revoked" as const,effective_status:"revoked",version:value.version+1} : value)]);
        setNotice(issued.link ? "Invitation saved. Copy or share the link now; it is shown only in this session." : "The earlier request was saved. Its original link cannot be recovered. Use explicit regeneration for a replacement.");
      }
      clearPending();dialog.current?.close();setAction(null);trigger.current?.focus();
      try{setRecords(await readRecords());}catch{setError("The action succeeded, but the list could not refresh. Reload to see current records.");}
    } catch {setUncertain(true);setError("We could not confirm this action. Retry the same request; no new request identifier will be used.");}
    finally{running.current=false;setBusy(false);}
  }
  function create(e:FormEvent) {
    e.preventDefault();if(busy||uncertain||conflict)return;
    const config=checkedInvitation({invitation_type:kind==="general" ? "general" : "individual",invitee_name:kind==="general" ? null : name.trim()||null,
      invitee_phone:kind==="phone" ? normalizePhone(contact,country) : null,invitee_email:kind==="email" ? contact : null,delivery_channel:channel,expiry_days:days});
    if(!config || kind==="phone" && !config.invitee_phone){setError("Enter one valid contact and an optional name of up to 200 characters. Phone validation checks format, not ownership.");return;}
    void perform(`/api/v1/events/${event.id}/invitations`,{expected_event_version:event.version,config},"create");
  }
  function confirm() {
    if(!action || !confirmed || busy || uncertain||conflict)return;
    const i=action.invitation;
    if(action.kind==="revoke")void perform(`/api/v1/invitations/${i.id}/revoke`,{expected_version:i.version,confirmed:true});
    else void perform(`/api/v1/invitations/${i.id}/regenerate`,{event_id:event.id,expected_event_version:event.version,expected_version:i.version,expiry_days:replacementDays,confirmed:true},"regenerate",i.id);
  }
  async function copy(value:string,label:string) {
    try{await navigator.clipboard.writeText(value);setNotice(`${label} copied. Paste it only where you intend to share it.`);}catch{setError("Clipboard access is unavailable. Select and copy the text below manually.");}
  }
  const message=fresh?.link ? invitationMessage(event.name,fresh.link,fresh.invitation.invitee_name) : "";
  return <div className="invitations-manager">
    <p className="workspace-intro">Invite people thoughtfully. Links preview your exchange; they do not create memberships or reserve participant places.</p>
    <p className="supporting text-muted">One active general link, up to 200 active individual invitations (including account-bound rejoining opportunities managed in People). Expired and revoked invitations remain in history and do not count towards that limit. General and email invitations support verified email registration. Phone claiming and formal decline require future secure phone verification.</p>
    {!available && <p className="workspace-card">New links and replacements are unavailable while registration is closed, full, past its deadline or outside the pre-draw registration stage. Existing invitations can still be revoked.</p>}
    <div role="status" aria-live="polite">{busy ? "Saving invitation…" : notice}</div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {uncertain && <button className="button button-secondary" disabled={busy} onClick={()=>{const saved=retry.current;if(saved)void perform(saved.path,saved.body);}}>Retry same request</button>}
    <p className="supporting"><button className="text-button" disabled={busy} onClick={()=>window.location.reload()}>Reload saved invitations and event</button></p>
    <form className="workspace-card invitation-form" onSubmit={create} aria-labelledby="create-invitation-heading">
      <h2 id="create-invitation-heading">Create an invitation</h2>
      <fieldset disabled={busy||recovering||uncertain||conflict||!available}><legend className="sr-only">Invitation details</legend>
        <label htmlFor="invitation-kind">Invitation type</label><select id="invitation-kind" value={kind} onChange={e=>{const value=e.target.value;setKind(value);setError("");setContact("");setName("");setChannel("copy");setDays(value==="general" ? 30 : 7);}}><option value="general">General shareable link</option><option value="phone">Individual · phone</option><option value="email">Individual · email</option></select>
        {kind!=="general" && <><label htmlFor="invitee-name">Invitee name (optional)</label><input id="invitee-name" value={name} maxLength={200} autoComplete="off" onChange={e=>setName(e.target.value)}/>
          {kind==="phone" && <><label htmlFor="invitee-country">Phone country</label><select id="invitee-country" value={country} onChange={e=>setCountry(e.target.value as CountryCode)}>{countries.map(c=><option key={c.code} value={c.code}>{c.label}</option>)}</select></>}
          <label htmlFor="invitee-contact">{kind==="phone" ? "Phone number" : "Email address"}</label><input id="invitee-contact" type={kind==="phone" ? "tel" : "email"} inputMode={kind==="phone" ? "tel" : "email"} maxLength={kind==="phone" ? 50 : 254} required autoComplete="off" value={contact} onChange={e=>{setContact(e.target.value);setError("");}} aria-describedby="contact-help"/>
          <p id="contact-help" className="supporting text-muted">{kind==="phone" ? "Choose the country for a national number, or enter a full international number. " : "Email casing is normalised; dots and +tags are preserved. "}Format validation does not verify ownership or delivery. Email targets require matching verified Auth email. Phone claiming is unavailable until secure phone verification exists.</p></>}
        <label htmlFor="invitation-expiry">Validity</label><select id="invitation-expiry" value={days} onChange={e=>setDays(Number(e.target.value))}>{[1,7,30,90].map(n=><option key={n} value={n}>{n} {n===1 ? "day" : "days"}</option>)}</select>
        <p className="supporting text-muted">Starts when saved, capped at the registration deadline if earlier. Reopening registration never extends a link.</p>
        <label htmlFor="invitation-channel">Intended sharing method</label><select id="invitation-channel" value={channel} onChange={e=>setChannel(e.target.value as Invitation["delivery_channel"])}><option value="copy">Copy and share manually</option>{kind!=="email" && <option value="manual_whatsapp">Manual WhatsApp</option>}{kind!=="phone" && <option value="manual_email">Manual email</option>}</select>
        <button className="button button-primary" type="submit"><Link2 size={18} aria-hidden="true"/>Generate invitation</button>
      </fieldset>
    </form>
    {fresh && <section className="workspace-card fresh-invitation" aria-labelledby="new-link-heading"><h2 id="new-link-heading">{fresh.link ? "Your new invitation link" : "Invitation saved; original link unavailable"}</h2>
      {fresh.link ? <><p>Copy this link now. It cannot be recovered after leaving or refreshing this page. Regeneration invalidates the previous link.</p><label htmlFor="fresh-link">Invitation link</label><textarea id="fresh-link" readOnly value={fresh.link} rows={3} autoComplete="off"/><div className="invitation-actions"><button className="button button-secondary" onClick={()=>void copy(fresh.link!,"Link")}><Copy size={18} aria-hidden="true"/>Copy link</button><button className="button button-secondary" onClick={()=>void copy(message,"Message")}>Copy message</button></div>
        <label htmlFor="fresh-message">Invitation message</label><textarea id="fresh-message" readOnly value={message} rows={5}/><div className="invitation-actions">
          {!fresh.invitation.invitee_email && <button className="button button-secondary" onClick={()=>{window.open(whatsappUrl(message,fresh.invitation.invitee_phone),"_blank","noopener,noreferrer");setNotice("WhatsApp opened for manual sharing. Sending, delivery and WhatsApp availability are not confirmed.");}}><MessageCircle size={18} aria-hidden="true"/>Open WhatsApp</button>}
          {!fresh.invitation.invitee_phone && <button className="button button-secondary" onClick={()=>{window.open(mailtoUrl(message,fresh.invitation.invitee_email),"_blank","noopener,noreferrer");setNotice("Email composition opened. No email has been sent by AnyGift.");}}><Mail size={18} aria-hidden="true"/>Compose email</button>}
        </div><p className="supporting text-muted">These actions open another app only when selected. A copied message is always available as a fallback. Loopback links work on this computer only.</p></> : <p>Only a hash was retained. No replacement has been generated. Find this invitation below and explicitly regenerate if you need a new link.</p>}
      <p className="supporting">Expires: {deadlineText(fresh.invitation.expires_at,event.timezone||"UTC")}</p>
    </section>}
    <section aria-labelledby="invitation-history-heading"><h2 id="invitation-history-heading">Saved invitations</h2>{!records.length ? <p className="workspace-card">No invitations yet. Generate a general link or a targeted invitation when registration is available.</p> : <div className="invitation-list">{records.map(i=><article className="workspace-card invitation-record" key={i.id}>
      <h3>{i.invitation_type==="general" ? "General shareable invitation" : i.invitee_name||"Individual invitation"}</h3><p>{i.invitee_phone||i.invitee_email||"Reusable · no target contact"}</p>
      <dl className="member-details"><div><dt>Stored status</dt><dd>{i.status}</dd></div><div><dt>Effective status</dt><dd>{i.effective_status}</dd></div><div><dt>Expires</dt><dd>{deadlineText(i.expires_at,event.timezone||"UTC")}</dd></div><div><dt>Intended method</dt><dd>{i.delivery_channel.replaceAll("_"," ")}</dd></div></dl>
      <p className="supporting text-muted">No delivery or acceptance is confirmed. Original links cannot be retrieved.</p>
      <div className="invitation-actions">{!["revoked","claimed","declined"].includes(i.status) && <button className="button button-secondary" disabled={busy||uncertain||conflict} onClick={e=>open("revoke",i,e)}>Revoke invitation</button>}
        {!["claimed","declined"].includes(i.status) && !records.some(r=>r.replaces_invitation_id===i.id) && <button className="button button-secondary" disabled={!available||busy||uncertain||conflict} onClick={e=>open("regenerate",i,e)}><RefreshCw size={16} aria-hidden="true"/>Regenerate link</button>}</div>
    </article>)}</div>}</section>
    <p className="supporting text-muted"><ShieldCheck size={16} aria-hidden="true"/> Target contacts are visible only to the controlling organiser. Public previews omit contacts and private arrangements.</p>
    <dialog className="event-dialog" ref={dialog} aria-labelledby="invitation-confirm-heading" onCancel={e=>{e.preventDefault();close();}}>
      <h2 id="invitation-confirm-heading">{action?.kind==="revoke" ? "Revoke this invitation?" : "Regenerate this invitation?"}</h2>
      <p>{action?.kind==="revoke" ? "The shared link will stop working permanently. Existing memberships will not change." : "The previous link will stop working permanently. A new link will be shown once; copy it before leaving."}</p>
      {action?.kind==="regenerate" && <><label htmlFor="replacement-validity">Replacement validity</label><select id="replacement-validity" value={replacementDays} disabled={busy||uncertain} onChange={e=>setReplacementDays(Number(e.target.value))}>{[1,7,30,90].map(n=><option value={n} key={n}>{n} {n===1 ? "day" : "days"}</option>)}</select></>}
      <label className="confirmation-check"><input type="checkbox" checked={confirmed} disabled={busy||uncertain} onChange={e=>setConfirmed(e.target.checked)}/>I understand that the previous link cannot be restored.</label>
      {error && <p role="alert" className="form-error">{error}</p>}
      {uncertain && <button className="button button-secondary" disabled={busy} onClick={()=>{const saved=retry.current;if(saved)void perform(saved.path,saved.body);}}>Retry same request</button>}
      <div className="invitation-actions"><button className="button button-secondary" ref={dismiss} disabled={busy} onClick={close}>Keep invitation unchanged</button><button className="button button-primary" disabled={!confirmed||busy||uncertain||conflict} onClick={confirm}>{busy ? "Saving…" : action?.kind==="revoke" ? "Confirm revoke invitation" : "Confirm regenerate link"}</button></div>
    </dialog>
  </div>;
}
