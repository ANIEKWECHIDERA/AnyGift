import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { returnPath, validCode, validEmail } from "@/features/auth/validation";
import { failure, privateResponse, readBody } from "@/features/auth/http";
export async function POST(request: NextRequest) {
  const body = await readBody(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : null;
  if (!validEmail(email) || !validCode(body?.code)) return failure("Enter your email and the six-digit code.", 400);
  const response = privateResponse(NextResponse.json({ destination: returnPath(body?.next) }));
  try {
    const client = await createClient(response, request.nextUrl.protocol === "https:");
    const { error } = await client.auth.verifyOtp({ email, token: body.code, type: "email" });
    if (error) {
      if (error.status === 429) return failure("Too many attempts. Please wait a minute before trying again.", 429, true);
      if (!error.status || error.status >= 500) return failure("The sign-in service is unavailable. Please try again shortly.", 503);
      return failure("That code is invalid or has expired. Check the code or request a new one.", 400);
    }
    return response;
  } catch { return failure("We couldn’t reach the sign-in service. Please try again shortly.", 503); }
}
