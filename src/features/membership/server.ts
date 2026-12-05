import "server-only";
import {createClient} from "@/lib/supabase/server";
import type {MemberManagement} from "./model";
export async function memberManagement(eventId:string){
  const client=await createClient(),result=await client.rpc("membership_management",{p_event_id:eventId});
  if(result.error)throw new Error("Membership management could not be loaded. Please retry.");
  return result.data as unknown as MemberManagement[];
}
