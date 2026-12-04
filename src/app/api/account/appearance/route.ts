import { NextRequest, NextResponse } from "next/server";
import { readBody, privateResponse, failure } from "@/features/auth/http";
import { isAppearance } from "@/features/appearance/theme";
import { mutationClient } from "@/features/account/mutation";
import { account } from "@/features/auth/account";

export async function GET() {
  const state = await account();
  if (state.kind !== "active") return failure("Account appearance is unavailable. Please sign in again.", state.kind === "anonymous" ? 401 : state.kind === "unavailable" ? 503 : 403);
  return privateResponse(NextResponse.json({ theme_preference: state.profile.theme_preference, owner: state.user.id }));
}
export async function POST(request: NextRequest) {
  const body = await readBody(request);
  if (!body || Object.keys(body).length !== 1 || !isAppearance(body.theme_preference)) return failure("Choose system, light or dark appearance only.", 400);
  const response = privateResponse(NextResponse.json({ theme_preference: body.theme_preference }));
  const access = await mutationClient(request, response);
  if (!access.ok) return access.response;
  const result = await access.client.from("profiles").update({ theme_preference: body.theme_preference }).eq("id", access.user.id).eq("account_status", "active").select("id").maybeSingle();
  if (result.error) return failure("We couldn’t save your appearance. Please try again shortly.", 503);
  if (!result.data) return failure("Your account cannot make changes at this time.", 403);
  return response;
}
