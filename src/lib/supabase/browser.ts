"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database as LocalDatabase } from "./database.types";
import { getSupabaseConfig } from "./env";

// The default schema comes from the actual local database, identity tables only.
export function createClient<Database = LocalDatabase>() {
  const { url, publishableKey } = getSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey, {
    cookieOptions: { secure: typeof window !== "undefined" && window.location.protocol === "https:", sameSite: "lax" },
  });
}
