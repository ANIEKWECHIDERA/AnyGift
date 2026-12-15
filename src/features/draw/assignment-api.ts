import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {reply,fail} from "@/features/registration/api";
import {drawFailure} from "./api";
import {personalAssignment} from "./assignment-model";
export async function assignmentRequest(request:NextRequest,id:string,reveal=false){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  if(reveal&&!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website to deliberately reveal your own recipient.");
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,"ACCESS_DENIED","Sign in with your active participant account.");
  if(!uuid(id))return drawFailure(carrier,"P0002");
  const member=request.headers.get("X-AnyGift-Member"),epoch=request.headers.get("X-AnyGift-Period"),context=request.headers.get("X-AnyGift-Draw");
  if(request.nextUrl.searchParams.size||(context!==null&&!/^[0-9a-f]{64}$/.test(context))||(member!==null||epoch!==null)&&(!uuid(member)||!epoch||!/^\d{1,19}$/.test(epoch))||(reveal&&(!member||!epoch||!context||!/^[0-9a-f]{64}$/.test(context))))return fail(carrier,400,"INVALID_INPUT","Use your current participant and draw context. Giver and recipient selectors are not accepted.");
  if(reveal){const body=await readBody(request,256);if(!body||Object.keys(body).length)return fail(carrier,400,"INVALID_INPUT","Reveal accepts only an empty object. Your assignment is derived from authenticated membership.");}
  const result=reveal?await auth.client.rpc("reveal_my_assignment",{p_event_id:id,p_expected_member:member!,p_expected_epoch:epoch!,p_expected_context:context!}):await auth.client.rpc("my_assignment_availability",{p_event_id:id,...member?{p_expected_member:member,p_expected_epoch:epoch!}:{}});
  if(result.error)return drawFailure(carrier,result.error.code);
  const data=personalAssignment(result.data);if(context&&data?.draw_context!==context)return drawFailure(carrier,"40001");return data?reply(carrier,{success:true,data}):drawFailure(carrier,"internal");
 }catch{return drawFailure(carrier,"internal");}
}
