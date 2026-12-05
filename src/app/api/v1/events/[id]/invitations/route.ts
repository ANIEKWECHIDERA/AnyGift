import type { NextRequest } from "next/server";
import { invitationRequest } from "@/features/invitations/api";
type Context = {params:Promise<{id:string}>};
export async function GET(request: NextRequest,{params}: Context) { return invitationRequest(request,"list",(await params).id); }
export async function POST(request: NextRequest,{params}: Context) { return invitationRequest(request,"create",(await params).id); }
