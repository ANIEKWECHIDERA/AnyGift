import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { Database as LocalDatabase } from "./database.types";
import { createCookieMethods } from "./cookies";
import { getSupabaseConfig } from "./env";

// Create a fresh instance per request. Pass the actual returned response in a
// Route Handler to persist cookie changes and SSR cache-protection
// headers together. Without a response, only cookie reads are supported.
// Proxy refreshes before read-only Server Components run.
export async function createClient<Database = LocalDatabase>(response?: NextResponse, secure = false) {
  const { url, publishableKey } = getSupabaseConfig();
  const cookieStore = await cookies();
  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: { secure, sameSite: "lax" },
    cookies: createCookieMethods(() => cookieStore.getAll(), response),
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
}
