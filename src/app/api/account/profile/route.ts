import { NextRequest, NextResponse } from "next/server";
import { readBody, privateResponse, failure } from "@/features/auth/http";
import { validateProfile } from "@/features/account/validation";
import { mutationClient } from "@/features/account/mutation";

export async function PATCH(request: NextRequest) {
  const validated = validateProfile(await readBody(request));
  if (validated.errors) return privateResponse(NextResponse.json({ error: "Check the highlighted fields.", fields: validated.errors }, { status: 400 }));
  const response = privateResponse(NextResponse.json({ profile: validated.data }));
  const access = await mutationClient(request, response);
  if (!access.ok) return access.response;
  const result = await access.client.from("profiles").update(validated.data).eq("id", access.user.id).eq("account_status", "active").select("id").maybeSingle();
  if (result.error) return failure("We couldn’t save your profile. Please try again shortly.", 503);
  if (!result.data) return failure("Your account cannot make changes at this time.", 403);
  return response;
}
