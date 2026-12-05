import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {cancellationReason} from "@/features/events/management-model";
import {participantName} from "@/features/registration/model";
import {reply,fail,dbFailure} from "@/features/registration/api";
const version=(v:unknown)=>Number.isInteger(v)&&Number(v)>0&&Number(v)<=2147483647;
export async function membershipRequest(request:NextRequest,operation:"list"|"remove"|"authorise"|"accept",id:string){
  const carrier=privateResponse(NextResponse.json({}));
  try{
    if(operation!=="list"&&!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website to manage membership.");
    const auth=await mutationClient(request,carrier);
    if(!auth.ok)return fail(carrier,auth.response.status,auth.response.status===401 ? "AUTH_REQUIRED" : "ACCESS_DENIED","Sign in with an active account.");
    if(!uuid(id))return fail(carrier,404,"NOT_FOUND","Membership unavailable.");
    if(operation==="list"){
      const r=await auth.client.rpc("membership_management",{p_event_id:id});return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
    }
    const body=await readBody(request,4096);
    const extras=operation==="remove" ? ["reason"] : operation==="authorise" ? ["request_id","expiry_days"] : ["display_name"];
    if(!body||body.confirmed!==true||!version(body.expected_version)||!version(body.expected_event_version)||Object.keys(body).some(k=>!["confirmed","expected_version","expected_event_version",...extras].includes(k)))
      return fail(carrier,400,"INVALID_INPUT","Confirm this action with the current saved versions and permitted fields.");
    if(operation==="remove"){
      const reason=cancellationReason(body.reason);if(!reason)return fail(carrier,400,"INVALID_INPUT","A non-empty internal removal reason of up to 1,000 characters is required.");
      const r=await auth.client.rpc("remove_event_participant",{p_member_id:id,p_expected_version:Number(body.expected_version),p_expected_event_version:Number(body.expected_event_version),p_reason:reason});
      return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
    }
    if(operation==="authorise"){
      const days=body.expiry_days===undefined ? 7 : body.expiry_days;
      if(!uuid(body.request_id)||!Number.isInteger(days)||Number(days)<1||Number(days)>90)return fail(carrier,400,"INVALID_INPUT","Use a stable request identifier and 1–90 days validity.");
      const r=await auth.client.rpc("authorise_member_rejoining",{p_member_id:id,p_expected_version:Number(body.expected_version),p_expected_event_version:Number(body.expected_event_version),p_request_id:body.request_id,p_expiry_days:Number(days)});
      if(r.error?.code==="55000"||r.error?.code==="23505")return fail(carrier,409,"STATE_CONFLICT","An active opportunity already exists or the 200 active individual invitation limit was reached. Reload People and Invitations.");
      return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
    }
    const name=participantName(body.display_name);if(!name)return fail(carrier,400,"INVALID_INPUT","Use a participant display name of 1–200 characters.");
    const r=await auth.client.rpc("accept_member_rejoining",{p_invitation_id:id,p_expected_version:Number(body.expected_version),p_expected_event_version:Number(body.expected_event_version),p_display_name:name});
    return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
  }catch{return dbFailure(carrier,"unavailable");}
}
