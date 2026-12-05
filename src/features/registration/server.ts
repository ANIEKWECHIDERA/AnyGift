import "server-only";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { invitationCookie, readInvitationContext, contextIdentifier } from "@/lib/invitation-context";
import { requireActive } from "@/features/auth/account";
import { uuid } from "@/features/events/model";
import type { JoinContext, JoinRequest, Registration } from "./model";
export async function continuationContext() {
  const value=(await cookies()).get(invitationCookie)?.value;
  const token=readInvitationContext(value,process.env.INVITATION_CONTEXT_SECRET||"");
  return token&&value ? {token,id:contextIdentifier(value)} : null;
}
export async function registrationContext(token:string) {
  const client=await createClient();const result=await client.rpc("invitation_registration_context",{p_token:token});
  return result.error ? {state:result.error.code==="P1001" ? "verification_required" : "unavailable"} : result.data as unknown as JoinContext;
}
export async function participantEvents(id?:string) {
  const client=await createClient();const result=await client.rpc("participant_workspace",id ? {p_event_id:id} : {});
  if(result.error)throw new Error("Your registration outcomes could not be loaded. Please retry.");
  return result.data as unknown as Registration[];
}
export async function requireParticipant(id:string,section="") {
  await requireActive(`/events/${id}/participant${section ? `/${section}` : ""}`);
  if(!uuid(id))notFound();
  const events=await participantEvents(),registration=events.find(r=>r.event.id===id);
  if(!registration)notFound();return {registration,events};
}
export async function joinRequests(id:string) {
  const client=await createClient();const result=await client.rpc("event_join_requests",{p_event_id:id});
  if(result.error)throw new Error("Registration requests could not be loaded. Please retry.");
  return result.data as unknown as JoinRequest[];
}
