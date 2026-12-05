import "server-only";
import {createClient} from "@/lib/supabase/server";
import type {Readiness} from "./readiness-model";
export async function eventReadiness(eventId:string){
 const client=await createClient(),result=await client.rpc("event_draw_readiness",{p_event_id:eventId});
 if(result.error)throw new Error("Readiness could not be loaded. No current readiness is assumed.");
 return result.data as unknown as Readiness;
}
