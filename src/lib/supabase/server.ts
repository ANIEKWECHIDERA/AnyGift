import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { Database as LocalDatabase } from "./database.types";
import { createCookieMethods } from "./cookies";
import { getSupabaseConfig } from "./env";

// Create a fresh instance per request. Pass the actual returned response in a
// future Route Handler to persist cookie changes and SSR cache-protection
// headers together. Without a response, only cookie reads are supported.
// Authentication, Server Actions and the refresh Proxy are a later task.
export async function createClient<Database = LocalDatabase>(response?: NextResponse) {
  const { url, publishableKey } = getSupabaseConfig();
  const cookieStore = await cookies();
  return createServerClient<Database>(url, publishableKey, {
    cookies: createCookieMethods(() => cookieStore.getAll(), response),
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
}
