import type { CookieMethodsServer } from "@supabase/ssr";
import type { NextResponse } from "next/server";

export function createCookieMethods(
  getAll: CookieMethodsServer["getAll"],
  response?: Pick<NextResponse, "cookies" | "headers">,
): CookieMethodsServer {
  return {
    getAll,
    setAll(cookiesToSet, cacheHeaders) {
      // Server Components cannot persist cookies or response headers. Fail
      // explicitly if an auth operation tries to refresh outside the Proxy.
      if (!response) {
        throw new Error("Supabase cookie updates require a writable NextResponse. Session refresh belongs in Proxy.");
      }
      Object.entries(cacheHeaders).forEach(([name, value]) => response.headers.set(name, value));
      cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    },
  };
}
