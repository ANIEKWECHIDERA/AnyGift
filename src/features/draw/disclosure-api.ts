import "server-only";
import {NextRequest,NextResponse} from "next/server";
import {mutationClient} from "@/features/account/mutation";
import {privateResponse,readBody,sameOrigin} from "@/features/auth/http";
import {uuid} from "@/features/events/model";
import {reply,fail} from "@/features/registration/api";
import {attestDisclosure,disclosureConfigured} from "./disclosure-provenance";
import {administrativeMapping} from "./disclosure-model";
import {createVerificationClient} from "@/lib/supabase/verification";
function rejected(carrier:NextResponse,code:string){
 const messages:Record<string,[number,string,string]>={
  "42501":[403,"ACCESS_DENIED","A current active controlling organiser and the authorised session are required."],P0002:[404,"NOT_FOUND","Administrative disclosure unavailable."],
  P2001:[409,"UNAVAILABLE_CONTEXT","The active draw is unavailable for administrative disclosure."],P5401:[429,"RATE_LIMITED","Wait at least sixty seconds before requesting another code. Up to six requests are allowed in ten minutes."],
  P5402:[409,"FRESH_VERIFICATION_REQUIRED","This authorisation is unavailable, expired or already used. Request and verify a fresh code for this event."],
 };
 const [status,name,message]=messages[code]??[503,"DISCLOSURE_UNCONFIRMED","Disclosure was not confirmed. The previous request may have been consumed. Keep assignments hidden and use fresh verification for another attempt."];
 const response=fail(carrier,status,name,message);if(status===429)response.headers.set("Retry-After","60");return response;
}
export async function disclosureRequest(request:NextRequest,id:string,operation:"request"|"verify"|"disclose"|"cancel"){
 const carrier=privateResponse(NextResponse.json({}));
 try{
  if(!sameOrigin(request))return fail(carrier,403,"ORIGIN_REJECTED","Use this website for deliberate administrative disclosure.");
  const auth=await mutationClient(request,carrier);if(!auth.ok)return fail(carrier,auth.response.status,auth.response.status>=500?"ACCESS_UNCONFIRMED":"ACCESS_DENIED",auth.response.status>=500?"Account access could not be checked. Keep assignments hidden and try again.":"Sign in with your active controlling organiser account.");
  if(!uuid(id))return rejected(carrier,"P0002");
  if(!disclosureConfigured())return fail(carrier,503,"DISCLOSURE_UNAVAILABLE","Secure administrative verification is unavailable. Assignments remain hidden.");
  const body=await readBody(request,1024),keys=body?Object.keys(body).sort().join(","):"";
  if(!body||request.nextUrl.searchParams.size||
   operation==="request"&&(keys!=="confirmed"||body.confirmed!==true)||
   operation==="verify"&&(keys!=="challenge_id,code"||!uuid(body.challenge_id)||typeof body.code!=="string"||!/^\d{6}$/.test(body.code))||
   operation==="disclose"&&(keys!=="authorization_id,confirmed"||!uuid(body.authorization_id)||body.confirmed!==true)||
   operation==="cancel"&&(keys!=="challenge_id"||!uuid(body.challenge_id)))return fail(carrier,400,"INVALID_INPUT","Use the current event's confirmation and verification form. Extra selectors and fields are not accepted.");
  if(operation==="request"){
   const created=await auth.client.rpc("request_assignment_disclosure",{p_event_id:id,p_confirmed:true});if(created.error)return rejected(carrier,created.error.code);
   const c=created.data as unknown as {challenge_id:string};
   if(!auth.user.email||!auth.user.email_confirmed_at)return rejected(carrier,"42501");
   const sent=await auth.client.auth.signInWithOtp({email:auth.user.email,options:{shouldCreateUser:false}});
   if(sent.error)return sent.error.status===429?rejected(carrier,"P5401"):rejected(carrier,"provider");
   const armed=await auth.client.rpc("arm_assignment_disclosure",attestDisclosure(auth.user.id,id,c.challenge_id));if(armed.error)return rejected(carrier,armed.error.code);
   const v=armed.data as unknown as {challenge_id:string;challenge_expires_at:string};return reply(carrier,{success:true,data:{challenge_id:v.challenge_id,challenge_expires_at:v.challenge_expires_at}});
  }
  if(operation==="verify"){
   const challenge=await auth.client.rpc("assignment_disclosure_challenge",{p_event_id:id,p_challenge_id:String(body.challenge_id)});if(challenge.error)return rejected(carrier,challenge.error.code);
   if(!auth.user.email||!auth.user.email_confirmed_at)return rejected(carrier,"42501");
   const verification=createVerificationClient();let committed=false,receivedSession=false;
   try{
   const actual=await verification.auth.verifyOtp({email:auth.user.email,token:String(body.code),type:"email"});
   receivedSession=!!actual.data.session;
   if(actual.error&&actual.error.status&&actual.error.status>=500)return rejected(carrier,"provider");
   if(actual.error)return actual.error.status===429?rejected(carrier,"P5401"):fail(carrier,400,"VERIFICATION_FAILED","That code could not be verified. Check the latest code, or request a fresh one after the cooldown.");
   if(actual.data.user?.id!==auth.user.id||!actual.data.session)return rejected(carrier,"42501");
   // This JWT was received directly from successful provider verification,
   // never accepted as a caller-supplied proof or refresh timestamp.
   const session=JSON.parse(Buffer.from(actual.data.session.access_token.split(".")[1],"base64url").toString()).session_id;
   if(!uuid(session))return rejected(carrier,"provider");
   const verified=await verification.rpc("authorize_assignment_disclosure",attestDisclosure(auth.user.id,id,String(body.challenge_id),{session,email:auth.user.email,code:String(body.code)}));if(verified.error)return rejected(carrier,verified.error.code);
   // Persist only a genuine same-actor session after the scoped DB gate commits.
   const persisted=await auth.client.auth.setSession({access_token:actual.data.session.access_token,refresh_token:actual.data.session.refresh_token});
   if(persisted.error||persisted.data.user?.id!==auth.user.id)return rejected(carrier,"provider");
   committed=true;
   const v=verified.data as unknown as {authorization_id:string;expires_at:string};return reply(carrier,{success:true,data:{authorization_id:v.authorization_id,expires_at:v.expires_at}});
   }finally{
    // Revoke only the unused new provider session, never the original session.
    if(receivedSession&&!committed)try{await verification.auth.signOut({scope:"local"});}catch{/* Scope remains unavailable or bounded by its expiry. */}
   }
  }
  if(operation==="cancel"){
   const result=await auth.client.rpc("cancel_assignment_disclosure",{p_event_id:id,p_challenge_id:String(body.challenge_id)});return result.error?rejected(carrier,result.error.code):reply(carrier,{success:true,data:{cancelled:true}});
  }
  const result=await auth.client.rpc("disclose_event_assignments",{p_event_id:id,p_authorization_id:String(body.authorization_id),p_confirmed:true});if(result.error)return rejected(carrier,result.error.code);
  const data=administrativeMapping(result.data);return data&&data.event_id===id?reply(carrier,{success:true,data}):rejected(carrier,"projection");
 }catch{return rejected(carrier,"internal");}
}
