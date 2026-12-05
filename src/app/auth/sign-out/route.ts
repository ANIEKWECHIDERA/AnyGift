import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { failure, privateResponse, sameOrigin } from "@/features/auth/http";
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return failure("Please sign out from AnyGift.", 403);
  // One literal flow flag, never a caller-supplied redirect destination.
  const destination=request.nextUrl.searchParams.get("next")==="invitation" ? "/sign-in?next=%2Fjoin%2Fcontinue" : "/";
  const invitationJson=request.nextUrl.searchParams.get("next")==="invitation"&&request.headers.get("content-type")?.split(";")[0]==="application/json";
  const response = privateResponse(invitationJson ? NextResponse.json({destination}) : new NextResponse(null, { status: 303, headers: { Location: destination } }));
  try {
    const client = await createClient(response, request.nextUrl.protocol === "https:");
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) return failure("We couldn’t sign you out. Please try again shortly.", 503);
    return response;
  } catch { return failure("We couldn’t sign you out. Please try again shortly.", 503); }
}
