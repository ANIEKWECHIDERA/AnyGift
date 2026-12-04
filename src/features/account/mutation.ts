import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { failure } from "@/features/auth/http";

export async function mutationClient(request: NextRequest, response: NextResponse) {
  try {
    const client = await createClient(response, request.nextUrl.protocol === "https:");
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return { ok: false as const, response: failure("Please sign in again before saving.", error?.status && error.status >= 500 ? 503 : 401) };
    const result = await client.from("profiles").select("account_status").eq("id", user.id).maybeSingle();
    if (result.error) return { ok: false as const, response: failure("We couldn’t check account access. Please try again shortly.", 503) };
    if (result.data?.account_status !== "active") return { ok: false as const, response: failure("Your account cannot make changes at this time.", 403) };
    return { ok: true as const, client, user };
  } catch { return { ok: false as const, response: failure("The account service is unavailable. Please try again shortly.", 503) }; }
}
