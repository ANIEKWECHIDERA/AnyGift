import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validEmail, RESEND_SECONDS } from "@/features/auth/validation";
import { failure, privateResponse, readBody } from "@/features/auth/http";
export async function POST(request: NextRequest) {
  const body = await readBody(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : null;
  if (!validEmail(email)) return failure("Enter a valid email address.", 400);
  const response = privateResponse(NextResponse.json({ cooldown: RESEND_SECONDS }));
  try {
    const client = await createClient(response, request.nextUrl.protocol === "https:");
    const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) {
      if (error.status === 429) return failure("Please wait before requesting another code. Try again in a minute.", 429, true);
      return failure("We couldn’t send a code right now. Please try again shortly.", 503);
    }
    return response;
  } catch { return failure("We couldn’t reach the sign-in service. Please try again shortly.", 503); }
}
