"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database as LocalDatabase } from "./database.types";
import { getSupabaseConfig } from "./env";

// The default schema comes from the actual local database, currently tableless.
export function createClient<Database = LocalDatabase>() {
  const { url, publishableKey } = getSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
