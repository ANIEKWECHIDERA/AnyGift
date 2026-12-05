import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";
import { privateResponse } from "@/features/auth/http";

export async function proxy(request: NextRequest) {
  // Internal render hint is always replaced, never accepted from a client.
  request.headers.delete("x-anygift-invitation-preview");
  if (request.nextUrl.pathname!=="/join/continue" && /^\/join\/[^/]+\/?$/.test(request.nextUrl.pathname)) {
    request.headers.set("x-anygift-invitation-preview","1");
    const preview = privateResponse(NextResponse.next({request}));
    preview.headers.set("Referrer-Policy","no-referrer");
    preview.headers.set("X-Robots-Tag","noindex, nofollow, noarchive");
    return preview;
  }
  let response = privateResponse(NextResponse.next({ request }));
  try {
    const { url, publishableKey } = getSupabaseConfig();
    const supabase = createServerClient<Database>(url, publishableKey, {
      cookieOptions: {
        secure: request.nextUrl.protocol === "https:",
        sameSite: "lax",
      },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          const previousCookies = response.cookies.getAll();
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          response = privateResponse(NextResponse.next({ request }));
          Object.entries(headers).forEach(([name, value]) =>
            response.headers.set(name, value),
          );
          previousCookies.forEach((cookie) => response.cookies.set(cookie));
          values.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
      },
    });
    await supabase.auth.getUser();
  } catch {
    /* Protected pages independently fail closed. */
  }
  if(request.nextUrl.pathname==="/join/continue"){
    response.headers.set("Referrer-Policy","no-referrer");response.headers.set("X-Robots-Tag","noindex, nofollow, noarchive");
  }
  return privateResponse(response);
}
export const config = {
  // Public pages also use account appearance when signed in. Assets stay
  // outside session refresh; every rendered response remains private/no-store.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
