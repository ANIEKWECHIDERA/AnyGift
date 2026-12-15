"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {LockKeyhole,CheckCircle2} from "lucide-react";
import {drawReceipt,type DrawReceipt} from "./model";
export function DrawCompletion({receipt}:{receipt:DrawReceipt}){
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus();},[]);
 return <section className="workspace-card draw-completion" role="status" aria-label="Draw completion"><CheckCircle2 aria-hidden="true"/><h2 ref={heading} tabIndex={-1}>Draw completed</h2><p>{receipt.participant_count} gift participants · {receipt.assignment_count} assignments · Draw version {receipt.draw_version}</p><p>Completed {new Intl.DateTimeFormat("en",{dateStyle:"medium",timeStyle:"medium",timeZone:"UTC"}).format(new Date(receipt.completed_at))} UTC.</p><p><strong>Registration is permanently locked.</strong> New registration and ordinary withdrawal, removal, changes to matching restrictions and redraw are unavailable.</p><p>Assignments remain confidential. Participants can open their own Gifting workspace to reveal their recipient. Organiser ownership does not reveal other assignments.</p><p className="supporting">No external notifications have been sent. After personal reveal, Gifting shows the assigned recipient’s preferences. Administrative disclosure requires separate fresh verification and is audited.</p></section>;
}
export function DrawInitiation({eventId,name,version,count,ready,configured,initialReceipt=null}:{eventId:string;name:string;version:number;count:number;ready:boolean;configured:boolean;initialReceipt?:DrawReceipt|null}){
 const router=useRouter(),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),cancel=useRef<HTMLButtonElement>(null),pending=useRef(false);
 const [busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[error,setError]=useState(""),[receipt,setReceipt]=useState(initialReceipt),[uncertain,setUncertain]=useState(false);
 const intent=useRef<{request_id:string;expected_event_version:number;confirmed:true}|null>(null);
 async function submit(){
  if(pending.current||(!confirmed&&!uncertain))return;pending.current=true;setBusy(true);setError("");
  intent.current??={request_id:crypto.randomUUID(),expected_event_version:version,confirmed:true};
  let outcomeUncertain=true;
  try{
   const response=await fetch(`/api/v1/events/${eventId}/draw`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(intent.current)}),result=await response.json().catch(()=>null);
   if([401,403,404].includes(response.status)){window.location.replace(window.location.pathname);return;}
   if(!response.ok||!result?.success){outcomeUncertain=response.status>=500;throw new Error(result?.error?.message||"The draw result is unconfirmed. Retry this same request or reload to retrieve any committed completion.");}
   const saved=drawReceipt(result.data);if(!saved||saved.event_id!==eventId)throw new Error("The draw result is unconfirmed. Retry the same request.");
   setReceipt(saved);setUncertain(false);dialog.current?.close();router.refresh();
  }catch(e){setUncertain(outcomeUncertain);setError(e instanceof Error?e.message:"Draw result unconfirmed. Retry the same request.");}finally{pending.current=false;setBusy(false);}
 }
 function close(){if(busy)return;dialog.current?.close();setConfirmed(false);trigger.current?.focus();}
 if(receipt)return <DrawCompletion receipt={receipt}/>;
 return <section className="workspace-card" aria-label="Initial draw initiation"><h2>Initiate the first draw</h2><p>The server rechecks every registered participant, account, gifting confirmation and matching restriction before committing all assignments together. A prior feasibility check is optional.</p>{!configured?<p role="status">Draw initiation is temporarily unavailable. Your event is unchanged.</p>:!ready?<p role="status">Resolve the outstanding readiness requirements and refresh before confirming the final roster.</p>:<p role="status">Preliminary requirements are satisfied for {count} registered gift participants.</p>}
  <button ref={trigger} className="button button-primary" type="button" disabled={!ready||!configured||busy} onClick={()=>{setConfirmed(false);setError("");dialog.current?.showModal();cancel.current?.focus();}}><LockKeyhole size={18} aria-hidden="true"/>Review and start draw</button>
  <dialog ref={dialog} className="event-dialog draw-dialog" aria-labelledby="draw-confirm-title" onCancel={e=>{if(busy)e.preventDefault();else close();}}><h2 id="draw-confirm-title">Permanently lock registration and draw?</h2><p><strong>{name}</strong> · {count} registered gift participants · Event version {version}.</p><ul><li>Confirm that this is the final intended roster.</li><li>Each registered gift participant receives exactly one assignment.</li><li>New registration, ordinary withdrawal, removal and matching restriction changes will be permanently closed.</li><li>Ordinary redraws and resets are not supported.</li></ul><label className="checkbox-label"><input type="checkbox" checked={confirmed} disabled={busy||uncertain} onChange={e=>setConfirmed(e.target.checked)}/>I confirm the final roster and permanent registration lock.</label>
   {busy&&<p role="status">Generating and committing the draw… Registration is locked only after successful commitment.</p>}{error&&<p className="form-error" role="alert">{error}</p>}
   <div className="form-actions"><button ref={cancel} type="button" className="button button-secondary" disabled={busy} onClick={close}>Keep preparing</button><button type="button" className="button button-primary" disabled={busy||(!confirmed&&!uncertain)} onClick={()=>void submit()}>{busy?"Drawing…":uncertain?"Recover same draw request":"Confirm and initiate draw"}</button>{error&&<button type="button" className="button button-secondary" disabled={busy} onClick={()=>window.location.reload()}>Reload saved event</button>}</div><p className="supporting">If a response is lost, retry the same request. Reloading retrieves actual aggregate completion without starting a new draw.</p>
  </dialog>
 </section>;
}
