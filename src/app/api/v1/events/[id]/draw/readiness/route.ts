import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {reply,fail} from "@/features/registration/api";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,auth.response.status===401?"AUTH_REQUIRED":auth.response.status===403?"ACCESS_DENIED":"UNAVAILABLE","An active authorised account is required to retrieve readiness.");
  const {id}=await params;if(!uuid(id))return fail(carrier,404,"NOT_FOUND","Readiness unavailable.");
  const result=await auth.client.rpc("event_draw_readiness",{p_event_id:id});
  if(!result.error)return reply(carrier,{success:true,data:result.data});
  if(result.error.code==="42501")return fail(carrier,403,"ACCESS_DENIED","An active authorised account is required.");
  if(result.error.code==="P0002")return fail(carrier,404,"NOT_FOUND","Readiness unavailable.");
  if(result.error.code==="P2001")return fail(carrier,409,"READINESS_UNAVAILABLE","Drafts use the existing event creation workspace.");
  return fail(carrier,503,"UNAVAILABLE","Readiness could not be loaded. No current readiness is assumed.");
 }catch{return fail(carrier,503,"UNAVAILABLE","Readiness could not be loaded. Please retry.");}
}
