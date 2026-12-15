"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {ExternalLink} from "lucide-react";
import {productUrl} from "@/features/gifting/model";
import type {PersonalAssignment} from "./assignment-model";
import {recipientProfile,type RecipientProfile} from "./recipient-model";
const labels={hobbies:"Hobbies and interests",favourite_brands:"Favourite brands",clothing_size:"Clothing size",shoe_size:"Shoe size",gifts_to_avoid:"Gifts to avoid",gift_restrictions:"Gift restrictions",personal_note:"A note for their giver"};
export function RecipientGifting({assignment:a}:{assignment:PersonalAssignment}){
 const {event_id:eventId,member_id:memberId,participation_epoch:epoch,draw_context:context}=a;
 const [data,setData]=useState<RecipientProfile|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);const serial=useRef(0),mounted=useRef(false);
 const refresh=useCallback(async()=>{const attempt=++serial.current;setLoading(true);try{
  const response=await fetch(`/api/v1/events/${eventId}/my-recipient`,{headers:{"X-AnyGift-Member":memberId,"X-AnyGift-Period":epoch,"X-AnyGift-Draw":context!},cache:"no-store"});
  const result=await response.json().catch(()=>null),v=recipientProfile(result?.data);
  if(!mounted.current||attempt!==serial.current)return;
  if(!response.ok||!result?.success||!v||v.event_id!==eventId||v.member_id!==memberId||v.participation_epoch!==epoch||v.draw_context!==context){setData(null);throw new Error("Recipient preferences are unavailable. Refresh your authorised assignment and try again.");}
  setData(v);setError("");
 }catch(e){if(mounted.current&&attempt===serial.current){setData(null);setError(e instanceof Error?e.message:"Recipient information could not be retrieved.");}}finally{if(mounted.current&&attempt===serial.current)setLoading(false);}},[eventId,memberId,epoch,context]);
 useEffect(()=>{mounted.current=true;const kickoff=setTimeout(()=>void refresh(),0);const check=()=>{if(document.visibilityState==="visible")void refresh();else{serial.current++;setData(null);}};window.addEventListener("focus",check);document.addEventListener("visibilitychange",check);return()=>{clearTimeout(kickoff);mounted.current=false;window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",check);};},[refresh]);
 const p=data?.preferences;
 return <section aria-label="Your recipient's gifting preferences"><h3>Ideas for your recipient</h3>{loading&&<p role="status">Checking authorised recipient preferences...</p>}{error&&<p role="alert" className="form-error">{error}</p>}{data&&!data.preferences_available&&<p>Optional preferences are currently unavailable. Your committed recipient is unchanged. No new draw has been made.</p>}
 {p&&<><p>{p.gift_preference_mode==="surprise"?"Surprise me: your recipient welcomes your choice of gift.":"Wishlist ideas are guidance, not a purchase obligation. Choose thoughtfully within the event budget."}</p>{p.gift_preference_mode==="wishlist"&&<ol className="recipient-wishlist">{p.wishlist_items.map(item=>{const url=productUrl(item.product_url);return <li className="workspace-card" key={item.display_order}><h4>{item.item_name}</h4>{item.description&&<p className="private-reason">{item.description}</p>}{url&&<a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="recipient-product-link">View product (external website)<ExternalLink size={16} aria-hidden="true"/></a>}</li>;})}</ol>}
 {(p.favourite_colours.length>0||Object.keys(labels).some(k=>p[k as keyof typeof labels]))&&<details><summary>Optional preferences and gift guidance</summary><dl className="recipient-preferences">{p.favourite_colours.length>0&&<div><dt>Favourite colours</dt><dd>{p.favourite_colours.join(", ")}</dd></div>}{Object.entries(labels).map(([key,label])=>p[key as keyof typeof labels]?<div key={key}><dt>{label}</dt><dd className="private-reason">{p[key as keyof typeof labels]}</dd></div>:null)}</dl></details>}
 </>}
 <button type="button" className="button button-secondary" disabled={loading} onClick={()=>void refresh()}>Refresh recipient preferences</button></section>;
}
