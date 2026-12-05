import type {NextRequest} from "next/server";
import {membershipRequest} from "@/features/membership/api";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){return membershipRequest(request,"list",(await params).id);}
