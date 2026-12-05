"use client";
import Link from "next/link";
import {useState} from "react";
import {RefreshCw,UserRound} from "lucide-react";
import {giftAction,giftStatus} from "./model";
import {giftRequest,giftAccessLost} from "./client";
import type {GiftStatus} from "./model";
export function GiftUnavailable(){return <section className="workspace-card gift-unavailable"><h2>Gifting profile unavailable</h2><p>Only active, accepted gift participants can edit an event profile before a draw, while registration is open or closed. Pending, rejected, withdrawn or removed membership does not grant access. Organising-only owners use event settings to change their participation.</p><p>No saved private preferences are shown here.</p></section>;}
export function GiftProfileStatus({eventId,initial}:{eventId:string;initial:GiftStatus|null}){
 const [data,setData]=useState(initial),[busy,setBusy]=useState(false),[error,setError]=useState(!initial),[unavailable,setUnavailable]=useState(false);
 async function retry(){if(busy)return;setBusy(true);try{setData(giftStatus(await giftRequest(`/api/v1/events/${eventId}/my-profile`)));setError(false);}catch(e){if(giftAccessLost(e)){setUnavailable(true);setData(null);}else setError(true);}finally{setBusy(false);}}
 if(unavailable)return <GiftUnavailable/>;
 return <section className="workspace-card gift-home-status" aria-labelledby="gift-home-heading"><h2 id="gift-home-heading"><UserRound size={21} aria-hidden="true"/>Your gifting profile</h2>
  {error?<><p role="alert">Your gifting profile status could not be loaded. No completion is assumed.</p><button type="button" className="button button-secondary" disabled={busy} onClick={()=>void retry()}><RefreshCw size={18} aria-hidden="true"/>{busy?"Loading profile status…":"Retry profile status"}</button></>:data&&<><p>{data.state==="not_started"?"Not started. Add your gift ideas, or explicitly choose Surprise me.":data.state==="complete"?"Gifting profile complete. This alone does not make you fully draw eligible.":data.requires_confirmation&&data.profile?.completed_at?"Review and confirm your retained preferences for this participation period.":"Your gifting profile is incomplete. Saved drafts remain available to continue."}</p><Link className="button button-primary" prefetch={false} href={`/events/${eventId}/participant/profile`}>{giftAction(data)}</Link></>}
  <p className="supporting text-muted">Private event preferences are separate from your global account profile. The organiser sees completion indicators, not your preferences. Assigned-giver access will arrive with the assignment feature.</p>
 </section>;
}
