"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./env";

// Supply the locally generated Database type when adding data queries. The
// unknown default keeps table access unavailable until a schema is verified.
export function createClient<Database = unknown>() {
  const { url, publishableKey } = getSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
