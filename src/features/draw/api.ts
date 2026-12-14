import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {reply,fail} from "@/features/registration/api";
import {executeDrawCandidate} from "@/features/matching/candidate-execution";
import {reserveFeasibility} from "@/features/matching/execution";
import {attestDraw,drawAuthorityConfigured,type DrawSnapshot} from "./provenance";
import {drawReceipt} from "./model";
export function drawFailure(carrier:NextResponse,code:string){
 const errors:Record<string,[number,string,string]>={
  "42501":[403,"ACCESS_DENIED","A current active authorised account and valid operation context are required."],P0002:[404,"NOT_FOUND","Draw information unavailable."],
  "22023":[400,"INVALID_INPUT","Use the saved event version, a stable request UUID and explicit permanent-lock confirmation."],
  "40001":[409,"VERSION_CONFLICT","The event or participation context changed. Refresh and review before a new attempt."],
  P2002:[409,"REQUEST_CONFLICT","This request identifier was used with different content. Recover the original request."],
  P2003:[409,"ALREADY_DRAWN","The first draw has already committed. Refresh to view its completion information."],
  P2004:[409,"NOT_READY","Resolve all roster, account, gifting and pending-application requirements before drawing."],
  P2001:[409,"UNAVAILABLE_CONTEXT","This assignment is unavailable in the current event or participation context."],
 };
 const [status,name,message]=errors[code]??[503,"UNCONFIRMED","The result could not be confirmed. Retry the same request to recover any committed result. Registration is locked only if the draw committed."];
 return fail(carrier,status,name,message);
}
export async function initiateDraw(request:NextRequest,id:string){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  if(!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website to deliberately initiate a draw.");
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,"ACCESS_DENIED","Sign in with the active controlling organiser account.");
  if(!uuid(id))return drawFailure(carrier,"P0002");
  const body=await readBody(request,1024);
  if(request.nextUrl.searchParams.size||!body||Object.keys(body).sort().join(",")!=="confirmed,expected_event_version,request_id"||!uuid(body.request_id)||body.confirmed!==true||!Number.isInteger(body.expected_event_version)||Number(body.expected_event_version)<1||Number(body.expected_event_version)>2147483647)return drawFailure(carrier,"22023");
  const prepared=await auth.client.rpc("prepare_initial_draw",{p_event_id:id,p_request_id:String(body.request_id),p_expected_version:Number(body.expected_event_version),p_confirmed:true});
  if(prepared.error)return drawFailure(carrier,prepared.error.code);
  const data=prepared.data as unknown as {receipt?:unknown;snapshot?:DrawSnapshot};
  if(data.receipt){const receipt=drawReceipt(data.receipt);return receipt?reply(carrier,{success:true,data:receipt}):drawFailure(carrier,"internal");}
  if(!drawAuthorityConfigured()||!data.snapshot)return fail(carrier,503,"DRAW_AUTHORITY_UNAVAILABLE","Draw initiation is temporarily unavailable. No draw was started.");
  const release=reserveFeasibility(auth.user.id);
  if(!release){const response=fail(carrier,429,"RATE_LIMITED","Matching computations are busy or the account reached six per minute. Wait and retry the same draw request.");response.headers.set("Retry-After","60");return response;}
  try{
   const s=data.snapshot,input={eventId:id,memberIds:s.members.map(m=>m.member_id),exclusions:s.applicable_exclusions.map(x=>({giverId:x.giver_member_id,recipientId:x.recipient_member_id}))};
   const solved=await executeDrawCandidate(input,request.signal);
   if(solved.outcome==="IMPOSSIBLE")return fail(carrier,409,"MATCHING_IMPOSSIBLE","The saved matching restrictions cannot produce a valid draw. No draw or registration lock was committed.");
   if(solved.outcome==="SEARCH_LIMIT_REACHED")return fail(carrier,503,"SEARCH_LIMIT_REACHED","Matching was unresolved within its execution limit. No draw was committed by this attempt. Retry the same request.");
   if(solved.outcome!=="FEASIBLE"||!solved.candidate)return drawFailure(carrier,"internal");
   const envelope=attestDraw(auth.user.id,String(body.request_id),s,solved.candidate);
   // Whole failed transactions only. A stale business version is returned to
   // the organiser; it never silently regenerates/overwrites another change.
   for(let attempt=0;attempt<2;attempt++){
    if(request.signal.aborted)return drawFailure(carrier,"aborted");
    const result=await auth.client.rpc("commit_initial_draw",envelope);
    if(result.error){if(attempt===0&&["40P01","55P03"].includes(result.error.code))continue;return drawFailure(carrier,result.error.code);}
    const receipt=drawReceipt(result.data);return receipt?reply(carrier,{success:true,data:receipt}):drawFailure(carrier,"internal");
   }
   return drawFailure(carrier,"internal");
  }finally{release();}
 }catch{return drawFailure(carrier,"internal");}
}
