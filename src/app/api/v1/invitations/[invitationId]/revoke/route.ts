import type { NextRequest } from "next/server";
import { invitationRequest } from "@/features/invitations/api";
export async function POST(request: NextRequest,{params}: {params:Promise<{invitationId:string}>}) { return invitationRequest(request,"revoke",(await params).invitationId); }
