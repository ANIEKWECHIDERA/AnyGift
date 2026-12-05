import type {NextRequest} from "next/server";
import {membershipRequest} from "@/features/membership/api";
export async function POST(request:NextRequest,{params}:{params:Promise<{memberId:string}>}){return membershipRequest(request,"authorise",(await params).memberId);}
