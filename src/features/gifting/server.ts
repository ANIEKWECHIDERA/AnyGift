import "server-only";
import {createClient} from "@/lib/supabase/server";
import type {OwnGifting,GiftingIndicators} from "./model";
// Independent database authorisation is retained; callers must not cache these
// results globally or infer that event ownership grants preference access.
export async function ownGiftProfile(eventId:string){
 const client=await createClient(),r=await client.rpc("my_gift_profile",{p_event_id:eventId});
 if(r.error)throw new Error("Your gifting profile is unavailable.");return r.data as unknown as OwnGifting;
}
export async function giftingIndicators(eventId:string){
 const client=await createClient(),r=await client.rpc("event_gifting_completion",{p_event_id:eventId});
 if(r.error)throw new Error("Gifting completion indicators are unavailable.");return r.data as unknown as GiftingIndicators;
}
