import type {NextRequest} from "next/server";
import {membershipRequest} from "@/features/membership/api";
export async function POST(request:NextRequest,{params}:{params:Promise<{invitationId:string}>}){return membershipRequest(request,"accept",(await params).invitationId);}
