"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {EyeOff,ShieldAlert} from "lucide-react";
import {administrativeMapping,type AdministrativeMapping} from "./disclosure-model";
type Challenge={challenge_id:string;challenge_expires_at:string};
type Authorization={authorization_id:string;expires_at:string};
export function AdministrativeDisclosure({eventId,configured}:{eventId:string;configured:boolean}){
 const [open,setOpen]=useState(false),[phase,setPhase]=useState<"confirm"|"code"|"authorized"|"shown">("confirm"),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[code,setCode]=useState(""),[error,setError]=useState("");
 const [challenge,setChallenge]=useState<Challenge|null>(null),[authorization,setAuthorization]=useState<Authorization|null>(null),[mapping,setMapping]=useState<AdministrativeMapping|null>(null);
 const modal=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),dismiss=useRef<HTMLButtonElement>(null),codeInput=useRef<HTMLInputElement>(null),heading=useRef<HTMLHeadingElement>(null),pending=useRef(false),generation=useRef(0),mounted=useRef(true);
 const base=`/api/v1/events/${eventId}/draw/admin-reveal`;
 const close=useCallback((restore=true)=>{
  generation.current++;setMapping(null);setAuthorization(null);setCode("");setChallenge(null);setConfirmed(false);setError("");setOpen(false);setPhase("confirm");modal.current?.close();
  if(challenge)void fetch(`${base}/cancel`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({challenge_id:challenge.challenge_id}),cache:"no-store",keepalive:true}).catch(()=>{});
  if(restore)trigger.current?.focus();
 },[base,challenge]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{if(open){modal.current?.showModal();dismiss.current?.focus();}},[open]);
 useEffect(()=>{if(phase==="code")codeInput.current?.focus();if(phase==="shown")heading.current?.focus();},[phase]);
 useEffect(()=>{const clear=()=>{setCode("");if(phase==="shown"||phase==="authorized")close(false);};window.addEventListener("blur",clear);window.addEventListener("focus",clear);window.addEventListener("pagehide",clear);const check=()=>{if(document.visibilityState!=="visible")clear();};document.addEventListener("visibilitychange",check);return()=>{window.removeEventListener("blur",clear);window.removeEventListener("focus",clear);window.removeEventListener("pagehide",clear);document.removeEventListener("visibilitychange",check);};},[close,phase]);
 async function submit(operation:"request"|"verify"|"disclose"){
  if(pending.current||!confirmed)return;if(operation==="verify"&&!/^\d{6}$/.test(code)){setError("Enter the six-digit code sent for this disclosure request.");return;}
  pending.current=true;setBusy(true);setError("");const intent=++generation.current;
  const body=operation==="request"?{confirmed:true}:operation==="verify"?{challenge_id:challenge?.challenge_id,code}:{authorization_id:authorization?.authorization_id,confirmed:true};
  setCode("");
  try{
   const response=await fetch(operation==="disclose"?base:`${base}/${operation}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});const result=await response.json().catch(()=>null);
   if(!mounted.current||intent!==generation.current)return;
   if(!response.ok||!result?.success){setMapping(null);setAuthorization(null);if(operation!=="verify"||response.status!==400){setChallenge(null);setPhase("confirm");}throw new Error(result?.error?.message||"The result is unconfirmed. Keep assignments hidden and request fresh verification.");}
   if(operation==="request"){setChallenge(result.data);setPhase("code");}
   else if(operation==="verify"){setAuthorization(result.data);setPhase("authorized");}
   else{const value=administrativeMapping(result.data);if(!value||value.event_id!==eventId)throw new Error("Disclosure was not confirmed. Request fresh verification before another attempt.");setMapping(value);setAuthorization(null);setPhase("shown");}
  }catch(e){if(mounted.current&&intent===generation.current){setMapping(null);setError(e instanceof Error?e.message:"Disclosure unconfirmed. Use fresh verification.");if(operation==="disclose"){setChallenge(null);setAuthorization(null);setPhase("confirm");}}}
  finally{pending.current=false;if(mounted.current)setBusy(false);}
 }
 return <section className="workspace-card admin-disclosure"><ShieldAlert aria-hidden="true"/><h2>Confidential organiser access</h2><p>Assignments are hidden by default. Ordinary organiser access does not reveal relationships or private gifting preferences.</p>
 {!configured?<p>Secure administrative identity verification is unavailable. All assignments remain hidden.</p>:<button ref={trigger} type="button" className="button button-secondary" onClick={()=>{setOpen(true);setError("");}}>Review administrative disclosure</button>}
 <dialog className="event-dialog admin-disclosure-dialog" ref={modal} aria-label="Confidential administrative disclosure" onCancel={e=>{e.preventDefault();close();}}>
 <h2>Confidential administrative disclosure</h2>
 {phase!=="shown"&&<><p>This deliberately reveals every giver and recipient in this event. If you participate, it also reveals your incoming giver. You cannot undo what you learn. Keep this information confidential.</p><p>Successful disclosure is audited. It does not reveal private gifting preferences, publish identities to participants or initiate another draw.</p></>}
 {phase==="confirm"&&<label className="confirmation-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>I understand the confidentiality impact and deliberately request access to all assignments.</label>}
 {phase==="code"&&<><p role="status">A fresh six-digit code was sent to your existing verified account email. It expires after ten minutes. Requesting another code requires a sixty-second cooldown.</p><form method="post" action={`${base}/verify`} onSubmit={e=>{e.preventDefault();void submit("verify");}}><div className="auth-field"><label htmlFor="admin-disclosure-code">Fresh identity verification code</label><input ref={codeInput} id="admin-disclosure-code" aria-invalid={!!error||undefined} aria-describedby={error?"admin-disclosure-error":undefined} name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value)} disabled={busy}/></div><button className="button button-primary" disabled={busy}>Verify identity</button></form></>}
 {phase==="authorized"&&<><p role="status">Identity verified for this event and draw. This single-use authorisation expires at {authorization?new Date(authorization.expires_at).toLocaleTimeString():"the stated time"}, within five minutes.</p><button type="button" className="button button-primary" disabled={busy} onClick={()=>void submit("disclose")}>Reveal all assignments now</button></>}
 {mapping&&phase==="shown"&&<><h3 ref={heading} tabIndex={-1}>Authorised assignment disclosure</h3><p role="status">Draw version {mapping.draw_version}. Disclosure recorded at {new Date(mapping.disclosed_at).toLocaleString()}. This authorisation has been consumed.</p><p>Names are event-specific and may be duplicated. Participant numbers identify rows within this draw view. Historical missing names are shown honestly. No contacts or private preferences are included.</p><table className="admin-assignment-table"><caption>Confidential giver and recipient relationships</caption><thead><tr><th scope="col">Row</th><th scope="col">Giver</th><th scope="col">Recipient</th></tr></thead><tbody>{mapping.assignments.map(row=><tr key={row.row}><th scope="row">{row.row}</th><td>{row.giver_display_name||"Name not supplied"}</td><td>{row.recipient_display_name||"Name not supplied"}<span className="supporting"> (participant #{row.recipient_row})</span></td></tr>)}</tbody></table><p>Hiding clears this view. Leaving, switching windows or refreshing hides it too. Another disclosure requires fresh verification; there is no mapping recovery, export or sharing action.</p></>}
 {busy&&<p role="status">{phase==="code"?"Verifying identity...":phase==="authorized"?"Authorising audited disclosure...":"Requesting fresh verification..."}</p>}{error&&<p id="admin-disclosure-error" className="form-error" role="alert">{error}</p>}
 <div className="invitation-actions"><button type="button" ref={dismiss} className="button button-secondary" onClick={()=>close()}><EyeOff size={18} aria-hidden="true"/>{phase==="shown"?"Hide assignments":"Cancel and keep assignments hidden"}</button>{phase==="confirm"&&<button type="button" className="button button-primary" disabled={busy||!confirmed} onClick={()=>void submit("request")}>Send fresh verification code</button>}{phase==="code"&&<button type="button" className="button button-secondary" disabled={busy} onClick={()=>void submit("request")}>Request a new code</button>}</div>
 </dialog></section>;
}
