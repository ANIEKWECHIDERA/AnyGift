import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { failure, privateResponse, sameOrigin } from "@/features/auth/http";
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return failure("Please sign out from AnyGift.", 403);
  const response = privateResponse(new NextResponse(null, { status: 303, headers: { Location: "/" } }));
  try {
    const client = await createClient(response, request.nextUrl.protocol === "https:");
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) return failure("We couldn’t sign you out. Please try again shortly.", 503);
    return response;
  } catch { return failure("We couldn’t sign you out. Please try again shortly.", 503); }
}
