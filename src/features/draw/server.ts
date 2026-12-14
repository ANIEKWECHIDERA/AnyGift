import "server-only";
import {createClient} from "@/lib/supabase/server";
import {drawReceipt} from "./model";
import {personalAssignment} from "./assignment-model";
export async function organiserDrawReceipt(eventId:string){
 const client=await createClient(),result=await client.rpc("initial_draw_receipt",{p_event_id:eventId});
 if(result.error)throw new Error("Draw completion could not be loaded");return drawReceipt(result.data);
}
export async function myAssignment(eventId:string,includeRecipient=true){
 const client=await createClient(),result=await client.rpc("my_assignment_availability",{p_event_id:eventId,p_include_recipient:includeRecipient});
 if(result.error)throw new Error("Assignment information unavailable");return personalAssignment(result.data);
}
