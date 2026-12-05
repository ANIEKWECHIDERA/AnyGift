import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {reply,fail} from "@/features/registration/api";
import {configurationProjection} from "./server";
import {executeFeasibility,reserveFeasibility} from "./execution";
import type {MatchingInput} from "./input";
type Snapshot={event_id:string;event_version:number;input_context:string;editable:boolean;registered_count:number;applicable_exclusion_count:number;members:{member_id:string}[];applicable_exclusions:{giver_member_id:string;recipient_member_id:string}[]};
function databaseFailure(carrier:NextResponse,code:string){
 const errors:Record<string,[number,string,string]>={"42501":[403,"ACCESS_DENIED","An active controlling organiser is required."],P0002:[404,"NOT_FOUND","Matching configuration unavailable."],P2001:[409,"MATCHING_UNAVAILABLE","Matching configuration is available only before the first draw in a published, uncancelled event."],"40001":[409,"VERSION_CONFLICT","Matching settings changed. Refresh to review the saved configuration before trying again."],"22023":[400,"INVALID_INPUT","Choose two different registered gift participants and a current saved version."]};
 const [status,name,message]=errors[code]??[503,"UNAVAILABLE","The result could not be confirmed. Refresh matching settings before retrying."];return fail(carrier,status,name,message);
}
export async function matchingRequest(request:NextRequest,id:string,operation:"configuration"|"change"|"feasibility"){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  if(operation!=="configuration"&&!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website to change restrictions or check feasibility.");
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,auth.response.status===401?"AUTH_REQUIRED":"ACCESS_DENIED","An active authorised account is required.");
  if(!uuid(id))return fail(carrier,404,"NOT_FOUND","Matching configuration unavailable.");
  if(operation==="change"){
   const body=await readBody(request,2048),keys=["expected_version","giver_member_id","recipient_member_id","mutual","action"];
   if(!body||Object.keys(body).sort().join(",")!==keys.sort().join(",")||!Number.isInteger(body.expected_version)||Number(body.expected_version)<1||Number(body.expected_version)>2147483647||!uuid(body.giver_member_id)||!uuid(body.recipient_member_id)||body.giver_member_id===body.recipient_member_id||typeof body.mutual!=="boolean"||!["add","remove"].includes(String(body.action)))return fail(carrier,400,"INVALID_INPUT","Submit one directional or mutual change using the current saved version.");
   const result=await auth.client.rpc("change_matching_exclusions",{p_event_id:id,p_expected_version:Number(body.expected_version),p_giver_member_id:String(body.giver_member_id),p_recipient_member_id:String(body.recipient_member_id),p_mutual:body.mutual,p_action:String(body.action)});
   return result.error?databaseFailure(carrier,result.error.code):reply(carrier,{success:true,data:configurationProjection(result.data)});
  }
  if(operation==="feasibility"&&request.nextUrl.searchParams.size)return fail(carrier,400,"INVALID_INPUT","Matching execution options cannot be supplied.");
  if(operation==="feasibility"){const body=await readBody(request,256);if(!body||Object.keys(body).length)return fail(carrier,400,"INVALID_INPUT","Feasibility uses the authorised saved roster and restrictions. No roster, seed or candidate can be submitted.");}
  const after=request.nextUrl.searchParams.get("after");
  if(operation==="configuration"&&([...request.nextUrl.searchParams.keys()].some(key=>key!=="after")||(after!==null&&!uuid(after))))return fail(carrier,400,"INVALID_INPUT","Use the returned restriction-page cursor.");
  const result=await auth.client.rpc("event_matching_configuration",{p_event_id:id,...operation==="configuration"&&after?{p_after:after}:{}});
  if(result.error)return databaseFailure(carrier,result.error.code);
  if(operation==="configuration")return reply(carrier,{success:true,data:configurationProjection(result.data)});
  const snapshot=result.data as unknown as Snapshot;
  if(!snapshot.editable)return databaseFailure(carrier,"P2001");
  const receipt={event_id:id,event_version:snapshot.event_version,input_context:snapshot.input_context,checked_at:new Date().toISOString(),participant_count:snapshot.registered_count,exclusion_count:snapshot.applicable_exclusion_count,draw_committed:false as const};
  if(snapshot.registered_count<3)return reply(carrier,{success:true,data:{...receipt,outcome:"INSUFFICIENT_PARTICIPANTS",diagnostic:"INSUFFICIENT_PARTICIPANTS"}});
  const release=reserveFeasibility(auth.user.id);
  if(!release){const response=fail(carrier,429,"RATE_LIMITED","Matching checks are busy or this account reached six checks per minute. Wait before retrying.");response.headers.set("Retry-After","60");return response;}
  try{
   const input:MatchingInput={eventId:id,memberIds:snapshot.members.map(m=>m.member_id),exclusions:snapshot.applicable_exclusions.map(x=>({giverId:x.giver_member_id,recipientId:x.recipient_member_id}))};
   const outcome=await executeFeasibility(input,request.signal);
   if(outcome.outcome==="INVALID_INPUT"||outcome.outcome==="INTERNAL_ERROR")return fail(carrier,503,"UNAVAILABLE","Matching could not be checked. No feasibility conclusion or draw was recorded.");
   return reply(carrier,{success:true,data:{...receipt,checked_at:new Date().toISOString(),...outcome}});
  }finally{release();}
 }catch{return fail(carrier,503,"UNAVAILABLE","Matching could not be checked or saved. Refresh matching settings before retrying.");}
}
