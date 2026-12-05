import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {reply,fail} from "@/features/registration/api";
import {checkedGiftConfig,validCompletion,type OwnGifting} from "./model";
const version=(v:unknown,min=1)=>Number.isInteger(v)&&Number(v)>=min&&Number(v)<=2147483647;
function failure(carrier:NextResponse,code:string){
 const errors:Record<string,[number,string,string]>={
  P0002:[404,"NOT_FOUND","Gifting information unavailable."],
  "42501":[403,"ACCESS_DENIED","An active authorised participant account is required."],
  P2001:[409,"GIFTING_UNAVAILABLE","Gifting edits are available only before a draw in open or closed registration."],
  P2002:[409,"WISHLIST_DISCARD_REQUIRED","Switching to Surprise me removes saved suggestions. Confirm that removal explicitly."],
  "40001":[409,"VERSION_CONFLICT","A newer profile, participation state or event was saved. Reload before continuing."],
  "22023":[400,"INVALID_INPUT","Check the gifting fields, suggestion identities, links and saved versions."],
 };
 const [status,name,message]=errors[code]??[503,"UNAVAILABLE","The save result is unconfirmed. Retry the same request or retrieve your actual saved profile."];
 return fail(carrier,status,name,message);
}
export async function giftingRequest(request:NextRequest,operation:"get"|"save"|"indicators",eventId:string){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  if(operation==="save"&&!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website to save your event gifting profile.");
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,auth.response.status===401?"AUTH_REQUIRED":"ACCESS_DENIED","Sign in with an active account.");
  if(!uuid(eventId))return fail(carrier,404,"NOT_FOUND","Gifting information unavailable.");
  if(operation!=="save"){
   const result=await auth.client.rpc(operation==="get"?"my_gift_profile":"event_gifting_completion",{p_event_id:eventId});return result.error?failure(carrier,result.error.code):reply(carrier,{success:true,data:result.data});
  }
  const body=await readBody(request,65536);
  if(!body||Object.keys(body).some(k=>!["expected_version","expected_event_version","request_id","config","complete","discard_wishlist"].includes(k))||!version(body.expected_version,0)||!version(body.expected_event_version)||!uuid(body.request_id)||typeof body.complete!=="boolean"||typeof body.discard_wishlist!=="boolean")return fail(carrier,400,"INVALID_INPUT","Use the current versions, a stable request identifier, explicit completion/discard choices and allowed gifting fields.");
  const config=checkedGiftConfig(body.config);if(!config||(body.complete&&!validCompletion(config)))return fail(carrier,400,"INVALID_INPUT","Provide valid suggestions or explicitly choose Surprise me. Optional preferences are not required.");
  // Optional intent guards bind the browser's immutable save to its original
  // membership. Authority still comes solely from the authenticated RPC caller.
  const member=request.headers.get("X-AnyGift-Member"),period=request.headers.get("X-AnyGift-Period");
  if(member!==null||period!==null){
   if(!uuid(member)||!period||!/^\d+$/.test(period)||(!Number.isSafeInteger(Number(period))||Number(period)<1))return fail(carrier,400,"INVALID_INPUT","Use the current authorised gifting context.");
   const current=await auth.client.rpc("my_gift_profile",{p_event_id:eventId});if(current.error)return failure(carrier,current.error.code);
   const own=current.data as unknown as OwnGifting;
   if(own.member_id!==member)return fail(carrier,409,"GIFTING_CONTEXT_CHANGED","The signed-in account changed. Reload the authorised workspace before editing.");
   if(own.participation_epoch!==Number(period))return fail(carrier,409,"GIFTING_PERIOD_CHANGED","Your participation period changed. Review the current saved profile before confirming again.");
  }
  const result=await auth.client.rpc("save_my_gift_profile",{p_event_id:eventId,p_expected_version:Number(body.expected_version),p_expected_event_version:Number(body.expected_event_version),p_request_id:body.request_id,p_config:config,p_complete:body.complete,p_discard_wishlist:body.discard_wishlist});
  return result.error?failure(carrier,result.error.code):reply(carrier,{success:true,data:result.data});
 }catch{return failure(carrier,"unavailable");}
}
