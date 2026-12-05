import "server-only";
import { createClient as publicClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";
import { createPreviewGuard, tokenHash } from "./preview-guard";
import type { Invitation } from "./model";
export async function invitations(eventId: string) {
  const client = await createClient();
  const result = await client.rpc("event_invitations",{p_event_id:eventId});
  if (result.error) throw new Error("Invitations could not be loaded. Please retry shortly.");
  return result.data as unknown as Invitation[];
}
export type Preview = {state: "valid" | "invalid" | "expired" | "revoked" | "unavailable" | "throttled"; event?: {
  name:string; theme:"classic"|"christmas"; description:string|null; exchange_date:string|null; exchange_time:string|null;
  exchange_at:string|null; timezone:string; budget_type:"none"|"fixed"|"maximum"|"range"; budget_min:string|null;
  budget_max:string|null; currency:string|null; registration_mode:"open"|"approval_required"; registration_deadline:string|null;
}};
const guard = createPreviewGuard();
export async function previewInvitation(token: string): Promise<Preview> {
  const hash = tokenHash(token);
  if (!guard(hash)) return {state:"throttled"};
  if (!hash) return {state:"invalid"};
  try {
    const {url,publishableKey} = getSupabaseConfig();
    // No cookies, Auth identity, privileged credential or session persistence on bearer URLs.
    const client = publicClient<Database>(url,publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:"no-store"})}});
    const result = await client.rpc("preview_invitation",{p_token_hash:hash});
    return result.error ? {state:"unavailable"} : result.data as unknown as Preview;
  } catch { return {state:"unavailable"}; }
}
