import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { mutationClient } from "@/features/account/mutation";
import { privateResponse, readBody, sameOrigin } from "@/features/auth/http";
import { uuid } from "@/features/events/model";
import { getAppBaseUrl } from "@/lib/app-env";
import { checkedInvitation } from "./model";
function reply(carrier: NextResponse, data: unknown, status = 200) {
  const response = privateResponse(NextResponse.json(data,{status}));
  for (const cookie of carrier.cookies.getAll()) response.cookies.set(cookie);
  return response;
}
function fail(carrier: NextResponse,status: number,code: string,message: string) {
  return reply(carrier,{success:false,error:{code,message}},status);
}
function dbFailure(carrier: NextResponse,code: string) {
  if (code === "P0002") return fail(carrier,404,"NOT_FOUND","Invitation unavailable.");
  if (code === "42501") return fail(carrier,403,"FORBIDDEN","An active controlling organiser account is required.");
  if (code === "40001") return fail(carrier,409,"VERSION_CONFLICT","The saved event, invitation or request has changed. Reload before continuing.");
  if (["55000","23505","P1005"].includes(code)) return fail(carrier,409,"STATE_CONFLICT","Invitation unavailable for this action. Check registration availability, existing general links and the 200 active individual invitation limit. Reload to see current records.");
  if (["22023","23514","23502","22P02","22001"].includes(code)) return fail(carrier,400,"INVALID_INPUT","Check the invitation type, contact, expiry and saved versions.");
  return fail(carrier,503,"UNAVAILABLE","We could not confirm this action. Retry the same request; a recovered invitation will need explicit regeneration to obtain a replacement link.");
}
const version = (value: unknown) => Number.isInteger(value) && Number(value)>0 && Number(value)<=2147483647;
export async function invitationRequest(request: NextRequest,operation: "list"|"create"|"revoke"|"regenerate",id: string) {
  const carrier = privateResponse(NextResponse.json({}));
  try {
    if (operation!=="list" && !sameOrigin(request)) return fail(carrier,403,"ORIGIN_REJECTED","Use this website to manage invitations.");
    const auth = await mutationClient(request,carrier);
    if (!auth.ok) return fail(carrier,auth.response.status,"ACCOUNT_REQUIRED","Sign in with an active account to manage invitations.");
    if (!uuid(id)) return fail(carrier,404,"NOT_FOUND","Invitation unavailable.");
    if (operation==="list") {
      const key = request.nextUrl.searchParams.get("request_id");
      if (key!==null && !uuid(key) || [...request.nextUrl.searchParams.keys()].some(k=>k!=="request_id")) return fail(carrier,400,"INVALID_INPUT","Use a valid request identifier.");
      const result = await auth.client.rpc("event_invitations",{p_event_id:id,...(key ? {p_request_id:key} : {})});
      return result.error ? dbFailure(carrier,result.error.code) : reply(carrier,{success:true,data:result.data});
    }
    const body = await readBody(request,4096);
    if (!body) return fail(carrier,400,"INVALID_INPUT","Submit a JSON invitation request of at most 4 KiB.");
    if (operation==="revoke") {
      if (body.confirmed!==true || !version(body.expected_version) || Object.keys(body).some(k=>!["expected_version","confirmed"].includes(k))) return fail(carrier,400,"INVALID_INPUT","Confirm revocation and provide the saved invitation version.");
      const result = await auth.client.rpc("revoke_event_invitation",{p_invitation_id:id,p_expected_version:Number(body.expected_version)});
      return result.error ? dbFailure(carrier,result.error.code) : reply(carrier,{success:true,data:result.data});
    }
    // Validate configuration BEFORE issuance so a bad base URL cannot lose the initial secret.
    const baseUrl = getAppBaseUrl();
    if (!uuid(body.request_id) || !version(body.expected_event_version)) return fail(carrier,400,"INVALID_INPUT","A stable request identifier and saved event version are required.");
    if (operation==="create") {
      if (Object.keys(body).some(k=>!["request_id","expected_event_version","config"].includes(k))) return fail(carrier,400,"INVALID_INPUT","Unexpected invitation fields.");
      const config = checkedInvitation(body.config);
      if (!config) return fail(carrier,400,"INVALID_INPUT","Use one valid target contact for individual invitations, no target for general links, and 1–90 days validity.");
      const result = await auth.client.rpc("issue_event_invitation",{p_event_id:id,p_expected_version:Number(body.expected_event_version),p_request_id:body.request_id,p_config:config});
      if (result.error) return dbFailure(carrier,result.error.code);
      const issued = result.data as {invitation:unknown;token:string|null;replayed:boolean};
      return reply(carrier,{success:true,data:{invitation:issued.invitation,replayed:issued.replayed,link:issued.token ? `${baseUrl}/join/${issued.token}` : null}},issued.replayed ? 200 : 201);
    }
    if (body.confirmed!==true || !uuid(body.event_id) || !version(body.expected_version) || !Number.isInteger(body.expiry_days) || Number(body.expiry_days)<1 || Number(body.expiry_days)>90 ||
      Object.keys(body).some(k=>!["request_id","expected_event_version","event_id","expected_version","expiry_days","confirmed"].includes(k))) return fail(carrier,400,"INVALID_INPUT","Confirm replacement with the event, saved versions and 1–90 days validity.");
    const result = await auth.client.rpc("issue_event_invitation",{p_event_id:body.event_id,p_expected_version:Number(body.expected_event_version),p_request_id:body.request_id,p_config:{expiry_days:Number(body.expiry_days)},p_replaces_id:id,p_invitation_version:Number(body.expected_version)});
    if (result.error) return dbFailure(carrier,result.error.code);
    const issued = result.data as {invitation:unknown;token:string|null;replayed:boolean};
    return reply(carrier,{success:true,data:{invitation:issued.invitation,replayed:issued.replayed,link:issued.token ? `${baseUrl}/join/${issued.token}` : null}});
  } catch { return dbFailure(carrier,"unavailable"); }
}
