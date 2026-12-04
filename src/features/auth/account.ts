import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { profileAccess } from "./validation";
import { cache } from "react";

export const account = cache(async function account() {
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return { kind: "anonymous" as const };
    const { data: profile, error: profileError } = await supabase.from("profiles").select("account_status, full_name, timezone, preferred_locale, theme_preference").eq("id", user.id).maybeSingle();
    const access = profileAccess(profile, !!profileError);
    if (access === "unavailable" || !profile) return { kind: "unavailable" as const, user };
    return { kind: access, user, profile };
  } catch { return { kind: "unavailable" as const }; }
});
export async function requireActive(path: "/dashboard" | "/create" | "/account/profile" | "/account/settings") {
  const state = await account();
  if (state.kind === "anonymous") redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  if (state.kind !== "active") redirect("/account/restricted");
  return state;
}
