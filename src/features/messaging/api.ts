import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {reply,fail} from "@/features/registration/api";
import {conversationList,messagePage,messageText,ownRead,perspective,position,reportReceipt,reportReasons,sentMessage} from "./model";
type Operation="discovery"|"first"|"history"|"send"|"read"|"report";
function rejected(carrier:NextResponse,code:string){
 const errors:Record<string,[number,string,string]>={
  "42501":[403,"ACCESS_DENIED","Use your current active participant account and session."],
  P0002:[404,"NOT_FOUND","Conversation or message unavailable."],
  "40001":[409,"CONTEXT_CHANGED","Your account, participation or draw context changed. Reload before retrying."],
  P6101:[409,"MESSAGING_UNAVAILABLE","Messaging is unavailable in the current relationship or event state. Outgoing messaging requires personal recipient reveal."],
  P6102:[409,"REQUEST_CONFLICT","This request was already committed with different content. Keep its original request identity and content."],
  P6103:[429,"RATE_LIMITED","Message limits have been reached. Wait before sending a new message; identical committed retries remain safe."],
 };
 const invalid=["22023","22P02","22003","22021","22P05"].includes(code);
 const [status,name,message]=errors[code]??(invalid?[400,"INVALID_INPUT","Check the message, position, page and current participation context. Extra fields are not accepted."]:[503,"RESULT_UNCONFIRMED","The result is unconfirmed. Reload current access and retry the same logical message ID with identical content; do not invent a new ID for an uncertain send."]);
 const response=fail(carrier,status,name,message);if(status===429)response.headers.set("Retry-After","60");return response;
}
export async function messagingRequest(request:NextRequest,id:string,operation:Operation,side?:string){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  const mutation=!["discovery","history"].includes(operation);
  if(mutation&&!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website for deliberate messaging actions.");
  const auth=await mutationClient(request,carrier);
  if(!auth.ok)return fail(carrier,auth.response.status,auth.response.status>=500?"ACCESS_UNCONFIRMED":"ACCESS_DENIED","Current account access could not be confirmed. Sign in or reload before retrying.");
  if(!uuid(id))return rejected(carrier,"P0002");
  id=id.toLowerCase();
  const member=request.headers.get("X-AnyGift-Member"),period=request.headers.get("X-AnyGift-Period"),context=request.headers.get("X-AnyGift-Draw");
  if(!uuid(member)||!period||!/^[1-9][0-9]{0,18}$/.test(period)||
   (context!==null&&!/^[0-9a-f]{64}$/.test(context))||(operation!=="discovery"&&!context))return rejected(carrier,"22023");
  const query=request.nextUrl.searchParams;
  if(operation!=="history"&&query.size||operation==="history"&&([...query.keys()].some(k=>!["before","after","limit"].includes(k)||query.getAll(k).length!==1)||query.has("before")&&query.has("after")))return rejected(carrier,"22023");
  const intent={p_expected_member:member!,p_expected_epoch:period,p_expected_context:context!};
  if(operation==="discovery"){
   const result=await auth.client.rpc("my_event_conversations",{p_event_id:id,p_expected_member:member!,p_expected_epoch:period,...context?{p_expected_context:context}:{}});
   if(result.error)return rejected(carrier,result.error.code);
   const data=conversationList(result.data);return data&&data.event_id===id&&data.member_id===member!.toLowerCase()?reply(carrier,{success:true,data}):rejected(carrier,"projection");
  }
  if(operation==="history"){
   const before=query.get("before"),after=query.get("after"),limit=query.get("limit");
   if(before!==null&&!position(before)||after!==null&&!position(after)||limit!==null&&(!/^\d{1,2}$/.test(limit)||Number(limit)<1||Number(limit)>50))return rejected(carrier,"22023");
   const result=await auth.client.rpc("conversation_messages",{p_conversation_id:id,...intent,...before!==null?{p_before:before}:{},...after!==null?{p_after:after}:{},p_limit:limit===null?30:Number(limit)});
   if(result.error)return rejected(carrier,result.error.code);
   const data=messagePage(result.data);return data&&data.conversation_id===id?reply(carrier,{success:true,data}):rejected(carrier,"projection");
  }
  // Allow the worst-case valid JSON escaping of 2,000 supplementary Unicode
  // codepoints, while keeping both decoded content and wire size bounded.
  const body=await readBody(request,operation==="read"?256:operation==="report"?16384:32768,true);
  if(!body)return rejected(carrier,"22023");
  const keys=Object.keys(body).sort().join(",");
  if(operation==="read"){
   if(keys!=="position"||!position(body.position))return rejected(carrier,"22023");
   const result=await auth.client.rpc("acknowledge_conversation_read",{p_conversation_id:id,...intent,p_position:body.position});
   if(result.error)return rejected(carrier,result.error.code);
   const data=ownRead(result.data);return data&&data.conversation_id===id?reply(carrier,{success:true,data}):rejected(carrier,"projection");
  }
  if(operation==="report"){
   if(!["reason","explanation,reason"].includes(keys)||typeof body.reason!=="string"||!reportReasons.some(v=>v===body.reason)||
    body.explanation!==undefined&&body.explanation!==null&&!messageText(body.explanation,1000))return rejected(carrier,"22023");
   const result=await auth.client.rpc("report_conversation_message",{p_message_id:id,...intent,p_reason:body.reason,...typeof body.explanation==="string"?{p_explanation:body.explanation}:{}});
   if(result.error)return rejected(carrier,result.error.code);
   const data=reportReceipt(result.data);return data?reply(carrier,{success:true,data}):rejected(carrier,"projection");
  }
  if(keys!=="client_message_id,content"||!uuid(body.client_message_id)||!messageText(body.content)||operation==="first"&&!perspective(side))return rejected(carrier,"22023");
  const result=operation==="first"
   ?await auth.client.rpc("send_my_event_message",{p_event_id:id,p_perspective:side!,...intent,p_client_message_id:body.client_message_id,p_content:body.content})
   :await auth.client.rpc("send_conversation_message",{p_conversation_id:id,...intent,p_client_message_id:body.client_message_id,p_content:body.content});
  if(result.error)return rejected(carrier,result.error.code);
  const data=sentMessage(result.data);return data&&(operation==="first"||data.conversation_id===id)?reply(carrier,{success:true,data}):rejected(carrier,"projection");
 }catch{return rejected(carrier,"internal");}
}
