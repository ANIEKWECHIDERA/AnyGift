import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { EventSummary } from "./model";
export async function ownedEvents(id?: string) {
  const client = await createClient();
  const result = await client.rpc("owned_event_summaries", id ? { p_event_id: id } : {});
  if (result.error) throw new Error("Your events could not be loaded. Please try again shortly.");
  return result.data as unknown as EventSummary[];
}
