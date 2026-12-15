"use client";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {Gift,LockKeyhole} from "lucide-react";
import {budgetText,exchangeText,type EventSummary} from "@/features/events/model";
import {personalAssignment,type PersonalAssignment} from "./assignment-model";
import {RecipientGifting} from "./recipient-profile";

type EventContext=Pick<EventSummary,"budget_type"|"budget_min"|"budget_max"|"currency"|"exchange_date"|"exchange_time"|"exchange_at"|"timezone">;
export function RevealWorkspace({eventId,initial,event}:{eventId:string;initial:PersonalAssignment|null;event:EventContext}){
 const [data,setData]=useState(initial),[phase,setPhase]=useState<"idle"|"loading"|"animating"|"result">(initial?.state==="revealed"?"result":"idle"),[error,setError]=useState("");
 const scope=useRef(initial),pending=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null),resultHeading=useRef<HTMLHeadingElement>(null),mounted=useRef(true);
 const clear=useCallback(()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;},[]);
 const restrict=useCallback(()=>{clear();setData(null);setPhase("idle");setError("Your account, participation or draw context changed. Reload the authorised workspace.");window.location.replace(window.location.pathname);},[clear]);
 const request=useCallback(async(reveal=false)=>{
  const original=scope.current;if(!original){window.location.reload();return null;}
  const headers:Record<string,string>={"Content-Type":"application/json","X-AnyGift-Member":original.member_id,"X-AnyGift-Period":original.participation_epoch};if(original.draw_context)headers["X-AnyGift-Draw"]=original.draw_context;
  const response=await fetch(`/api/v1/events/${eventId}/draw/${reveal?"reveal":"assignment"}`,{method:reveal?"POST":"GET",headers,cache:"no-store",...reveal?{body:"{}"}:{}});
  if([401,403,404,409].includes(response.status)){restrict();return null;}
  const result=await response.json().catch(()=>null),saved=personalAssignment(result?.data);
  if(!response.ok||!result?.success||!saved)throw new Error(result?.error?.message||"The result is unconfirmed. Refresh or retry your own reveal safely.");
  if(saved.event_id!==eventId||saved.member_id!==original.member_id||saved.participation_epoch!==original.participation_epoch||(original.draw_context&&saved.draw_context!==original.draw_context)){restrict();return null;}
  // A waiting page may discover the first committed draw for the same member
  // and epoch. Adopt that newly authorised context, never a different account.
  if(!original.draw_context&&saved.draw_context)scope.current=saved;
  return saved;
 },[eventId,restrict]);
 const refresh=useCallback(async()=>{if(pending.current)return;pending.current=true;try{const saved=await request();if(saved&&mounted.current){setData(saved);setError("");if(saved.state==="revealed")setPhase("result");}}catch{if(mounted.current)setError("Assignment availability could not be refreshed. No new result is assumed. Retry or reload.");}finally{pending.current=false;}},[request]);
 useEffect(()=>{mounted.current=true;const check=()=>{if(document.visibilityState==="visible")void refresh();};window.addEventListener("focus",check);document.addEventListener("visibilitychange",check);return()=>{mounted.current=false;clear();window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",check);};},[refresh,clear]);
 function finish(){clear();setPhase("result");requestAnimationFrame(()=>resultHeading.current?.focus());}
 async function reveal(){if(pending.current)return;pending.current=true;setPhase("loading");setError("");try{const saved=await request(true);if(!saved||!mounted.current)return;if(saved.state!=="revealed"||!saved.revealed_at)throw new Error("Your reveal was not confirmed. Refresh to retrieve the actual saved state.");setData(saved);if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)finish();else{setPhase("animating");timer.current=setTimeout(finish,2400);}}catch(e){if(mounted.current){setPhase("idle");setError(e instanceof Error?e.message:"Reveal unconfirmed. Retry safely.");}}finally{pending.current=false;}}
 useEffect(()=>{if(phase!=="animating")return;const media=window.matchMedia("(prefers-reduced-motion: reduce)");const reduced=()=>{if(media.matches){clear();setPhase("result");}};media.addEventListener("change",reduced);return()=>media.removeEventListener("change",reduced);},[phase,clear]);
 return <section className="workspace-card personal-reveal" aria-label="Your confidential assignment"><LockKeyhole aria-hidden="true"/><h2>Your confidential assignment</h2>
  {error&&<p className="form-error" role="alert">{error}</p>}
  {!data?<p>Assignment information is unavailable. Reload to retrieve your authorised state.</p>:phase==="loading"?<p role="status">Confirming your own saved recipient…</p>:phase==="animating"?<div className="wheel-experience"><p role="status">Your reveal succeeded. The wheel is a decoration; your recipient was already assigned.</p><div className="gift-wheel" aria-hidden="true">{Array.from({length:8},(_,i)=><Gift key={i} className={`wheel-gift wheel-gift-${i}`} size={28}/>)}</div><button className="button button-secondary" type="button" onClick={finish}>Skip animation</button></div>:data.state==="revealed"?<div className="recipient-result"><h3 ref={resultHeading} tabIndex={-1}>You’re giving to</h3><p className="recipient-name" role="status">{data.recipient_display_name||"Name not supplied"}</p><p>{budgetText(event)}</p><p>{exchangeText(event)}</p><p>Keep your recipient secret. This is your committed assignment, and it will stay the same after refresh.</p><RecipientGifting key={`${eventId}:${data.member_id}:${data.participation_epoch}:${data.draw_context}`} assignment={data}/></div>:data.state==="ready"?<><h3>Your recipient is ready to reveal</h3><p>The organiser has completed the draw. Your recipient is already secretly assigned. Reveal only your own recipient when you are ready.</p><button className="button button-primary" type="button" onClick={()=>void reveal()}><Gift size={20} aria-hidden="true"/>Reveal my recipient</button></>:data.state==="waiting"?<><h3>Waiting for the organiser’s draw</h3><p>Complete your event-specific gifting Profile and wait for the organiser to establish the final roster. No recipient has been revealed.</p></>:<><h3>Assignment unavailable</h3><p>Personal reveal requires current gift participation and an active completed draw. Organising-only roles have no personal assignment. Cancelled and historical states do not permit reveal.</p></>}
  {phase!=="loading"&&phase!=="animating"&&<button className="button button-secondary" type="button" onClick={()=>void refresh()}>Refresh assignment availability</button>}
  <Link className="button button-secondary" prefetch={false} href={`/events/${eventId}/participant`}>Back to participant home</Link>
 </section>;
}
