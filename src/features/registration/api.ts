import "server-only";
import { NextRequest,NextResponse } from "next/server";
import { mutationClient } from "@/features/account/mutation";
import { privateResponse,readBody,sameOrigin } from "@/features/auth/http";
import { uuid } from "@/features/events/model";
import { cancellationReason } from "@/features/events/management-model";
import { tokenHash,createPreviewGuard } from "@/features/invitations/preview-guard";
import { invitationCookie,contextSeconds,readInvitationContext,signInvitationContext,contextIdentifier } from "@/lib/invitation-context";
import { participantName } from "./model";
const contextGuard=createPreviewGuard();
function reply(carrier:NextResponse,data:unknown,status=200) {
  const response=privateResponse(NextResponse.json(data,{status}));response.headers.set("Referrer-Policy","no-referrer");
  for(const cookie of carrier.cookies.getAll())response.cookies.set(cookie);return response;
}
function fail(carrier:NextResponse,status:number,code:string,message:string){return reply(carrier,{success:false,error:{code,message}},status);}
function dbFailure(carrier:NextResponse,code:string) {
  const failures:Record<string,[number,string,string]>={
    P1001:[403,"CONTACT_VERIFICATION_REQUIRED","Verify your current account email before responding."],
    P1002:[409,"INVITATION_UNAVAILABLE","This invitation cannot be used. It may be expired, revoked or already used. No registration has been confirmed."],
    P1003:[403,"CONTACT_VERIFICATION_REQUIRED","Phone invitations require secure phone verification, which is not available yet. Email verification does not prove phone ownership."],
    P1004:[403,"INVITATION_IDENTITY_MISMATCH","This invitation cannot be claimed or declined by the current verified identity. No target contact is disclosed."],
    P1005:[409,"INVALID_MEMBERSHIP_TRANSITION","This action is unavailable for the saved registration. Reload the outcome. Organisers must use participation settings."],
    P1006:[409,"EVENT_FULL","No participant places remain. No new registration or claim was completed."],
    P1007:[409,"REGISTRATION_CLOSED","Registration is unavailable in this event state or after its deadline."],
    P1008:[409,"APPLICANT_INELIGIBLE","The applicant is not currently eligible for approval."],
    "40001":[409,"VERSION_CONFLICT","A newer event or registration decision was saved. Reload before trying again."],
    "42501":[403,"ACCESS_DENIED","An active authorised account is required."],
    P0002:[404,"NOT_FOUND","Registration unavailable."],
    "22023":[400,"INVALID_INPUT","Check the participant name, saved versions and review note."],
  };
  const [status,name,message]=failures[code]||[503,"UNAVAILABLE","We could not confirm the result. Retry the same action or reload your actual registration outcome."];
  return fail(carrier,status,name,message);
}
const version=(v:unknown)=>Number.isInteger(v)&&Number(v)>0&&Number(v)<=2147483647;
export {reply,fail,dbFailure};
export async function registrationRequest(request:NextRequest,operation:"context"|"accept"|"decline"|"requests"|"approve"|"reject"|"withdraw",id?:string) {
  const carrier=privateResponse(NextResponse.json({}));
  try {
    if(operation!=="requests"&&!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website to respond or review registrations.");
    if(operation==="context"){
      const body=await readBody(request,256);const hash=typeof body?.token==="string" ? tokenHash(body.token) : null;
      if(!contextGuard(hash)){const r=fail(carrier,429,"RATE_LIMITED","Wait a minute before continuing.");r.headers.set("Retry-After","60");return r;}
      if(!hash||!body||Object.keys(body).some(k=>k!=="token"))return fail(carrier,400,"INVITATION_UNAVAILABLE","Open the original invitation link to continue.");
      const signed=signInvitationContext(body.token as string,process.env.INVITATION_CONTEXT_SECRET||"");
      carrier.cookies.set(invitationCookie,signed,{httpOnly:true,sameSite:"lax",secure:request.nextUrl.protocol==="https:",path:"/",maxAge:contextSeconds});
      return reply(carrier,{success:true,data:{destination:"/join/continue"}});
    }
    const auth=await mutationClient(request,carrier);
    if(!auth.ok)return fail(carrier,auth.response.status,auth.response.status===401 ? "AUTH_REQUIRED" : "ACCESS_DENIED","Sign in with an active account to continue.");
    if(id&&!uuid(id))return fail(carrier,404,"NOT_FOUND","Registration unavailable.");
    if(operation==="requests"){
      const r=await auth.client.rpc("event_join_requests",{p_event_id:id!});return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
    }
    const body=await readBody(request,4096);if(!body)return fail(carrier,400,"INVALID_INPUT","Submit a JSON registration request of at most 4 KiB.");
    if(body.confirmed!==true)return fail(carrier,400,"CONFIRMATION_REQUIRED","Explicitly confirm this action.");
    if(operation==="accept"||operation==="decline"){
      const token=readInvitationContext(request.cookies.get(invitationCookie)?.value,process.env.INVITATION_CONTEXT_SECRET||"");
      if(!token)return fail(carrier,409,"CONTEXT_EXPIRED","Invitation context expired. Reopen the original link and continue again.");
      if(body.context_id!==contextIdentifier(request.cookies.get(invitationCookie)!.value))return fail(carrier,409,"CONTEXT_CHANGED","This tab's invitation context changed. Reopen its original link before responding; no registration was made.");
      if(Object.keys(body).some(k=>!["confirmed","context_id",...(operation==="accept" ? ["display_name","expected_version"] : [])].includes(k)))return fail(carrier,400,"INVALID_INPUT","Unexpected registration fields.");
      if(operation==="decline"){
        const r=await auth.client.rpc("decline_event_invitation",{p_token:token});return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
      }
      const name=participantName(body.display_name);
      if(!name||!version(body.expected_version))return fail(carrier,400,"INVALID_INPUT","Enter a participant name of 1–200 characters and reload the saved event version.");
      const r=await auth.client.rpc("accept_event_invitation",{p_token:token,p_display_name:name,p_expected_version:Number(body.expected_version)});
      return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
    }
    const allowed=operation==="withdraw" ? ["confirmed","expected_version","expected_event_version"] : ["confirmed","expected_version","expected_event_version","note"];
    if(Object.keys(body).some(k=>!allowed.includes(k))||!version(body.expected_version)||!version(body.expected_event_version))return fail(carrier,400,"INVALID_INPUT","Confirm the action using current saved versions.");
    if(operation==="withdraw"){
      const r=await auth.client.rpc("withdraw_event_membership",{p_member_id:id!,p_expected_version:Number(body.expected_version),p_expected_event_version:Number(body.expected_event_version)});
      return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
    }
    const note=cancellationReason(body.note);if(note===undefined)return fail(carrier,400,"INVALID_INPUT","Use an optional internal note of up to 1,000 characters.");
    const r=await auth.client.rpc("review_join_request",{p_request_id:id!,p_expected_version:Number(body.expected_version),p_expected_event_version:Number(body.expected_event_version),p_decision:operation==="approve" ? "approved" : "rejected",...(note ? {p_note:note} : {})});
    return r.error ? dbFailure(carrier,r.error.code) : reply(carrier,{success:true,data:r.data});
  }catch{return dbFailure(carrier,"unavailable");}
}
