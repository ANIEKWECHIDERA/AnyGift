import "server-only";
import {createClient} from "@/lib/supabase/server";
import type {MatchingConfiguration} from "./model";
export function configurationProjection(value:unknown):MatchingConfiguration{
 const raw=value as MatchingConfiguration;
 return {event_id:raw.event_id,event_version:raw.event_version,event_status:raw.event_status,measured_at:raw.measured_at,editable:raw.editable,registered_count:raw.registered_count,applicable_exclusion_count:raw.applicable_exclusion_count,input_context:raw.input_context,preliminary_ready:raw.preliminary_ready,
  members:raw.members.map(m=>({member_id:m.member_id,display_name:m.display_name,is_organiser:m.is_organiser})),exclusions:raw.exclusions.map(x=>({id:x.id,giver_member_id:x.giver_member_id,recipient_member_id:x.recipient_member_id,giver_name:x.giver_name,recipient_name:x.recipient_name,applicable:x.applicable,created_at:x.created_at})),has_more:raw.has_more,next_cursor:raw.next_cursor,...typeof raw.changed_count==="number"?{changed_count:raw.changed_count}:{}};
}
export async function matchingConfiguration(eventId:string){const client=await createClient(),result=await client.rpc("event_matching_configuration",{p_event_id:eventId});if(result.error)throw new Error("Matching settings could not be loaded");return configurationProjection(result.data);}
