import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {giftText} from "@/features/gifting/model";
import {participantName} from "@/features/registration/model";
import {reply,fail} from "@/features/registration/api";
import {recipientProfile} from "./recipient-model";
function recipientFailure(carrier:NextResponse,code:string){
 const errors:Record<string,[number,string,string]>={"42501":[403,"ACCESS_DENIED","Use your current active participant account."],P0002:[404,"NOT_FOUND","Participant information unavailable."],"22023":[400,"INVALID_INPUT","Check your event name, saved versions and current participation context. Extra selectors are not accepted."],"40001":[409,"VERSION_CONFLICT","The saved event or participation context changed. Reload and review before retrying."],P2001:[409,"UNAVAILABLE_CONTEXT","This operation is unavailable in the current event lifecycle."]};
 const [status,name,message]=errors[code]??[503,"UNCONFIRMED","The result could not be confirmed. Reload your authorised workspace to check the saved state before retrying."];
 return fail(carrier,status,name,message);
}
export async function recipientRequest(request:NextRequest,id:string){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,"ACCESS_DENIED","Sign in with your active participant account.");
  if(!uuid(id))return recipientFailure(carrier,"P0002");
  const member=request.headers.get("X-AnyGift-Member"),epoch=request.headers.get("X-AnyGift-Period"),context=request.headers.get("X-AnyGift-Draw");
  if(request.nextUrl.searchParams.size||!uuid(member)||!epoch||!/^\d{1,19}$/.test(epoch)||!context||!/^[0-9a-f]{64}$/.test(context))return recipientFailure(carrier,"22023");
  const result=await auth.client.rpc("my_recipient_profile",{p_event_id:id,p_expected_member:member!,p_expected_epoch:epoch,p_expected_context:context});
  if(result.error)return recipientFailure(carrier,result.error.code);
  const data=recipientProfile(result.data);return data?reply(carrier,{success:true,data}):recipientFailure(carrier,"internal");
 }catch{return recipientFailure(carrier,"internal");}
}
export async function eventNameRequest(request:NextRequest,id:string){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  if(!sameOrigin(request))return recipientFailure(carrier,"42501");
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,"ACCESS_DENIED","Sign in with your active participant account.");
  if(!uuid(id))return recipientFailure(carrier,"P0002");
  const member=request.headers.get("X-AnyGift-Member");
  const b=await readBody(request,2048),name=giftText(participantName(b?.display_name),200,false);
  if(!uuid(member)||request.nextUrl.searchParams.size||!b||Object.keys(b).sort().join(",")!=="display_name,expected_event_version,expected_version"||!name||![b.expected_version,b.expected_event_version].every(v=>Number.isInteger(v)&&Number(v)>0&&Number(v)<=2147483647))return recipientFailure(carrier,"22023");
  const own=await auth.client.from("event_members").select("id").eq("event_id",id).eq("user_id",auth.user.id).maybeSingle();
  if(own.error)return recipientFailure(carrier,"internal");if(!own.data)return recipientFailure(carrier,"P0002");if(own.data.id!==member?.toLowerCase())return recipientFailure(carrier,"40001");
  const result=await auth.client.rpc("save_my_event_name",{p_event_id:id,p_display_name:name,p_expected_version:Number(b.expected_version),p_expected_event_version:Number(b.expected_event_version)});
  if(result.error)return recipientFailure(carrier,result.error.code);
  const v=result.data as unknown as {display_name:string;member_version:number;event_version:number};
  return reply(carrier,{success:true,data:{display_name:v.display_name,member_version:v.member_version,event_version:v.event_version}});
 }catch{return recipientFailure(carrier,"internal");}
}
