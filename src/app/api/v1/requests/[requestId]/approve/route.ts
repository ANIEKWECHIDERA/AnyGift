import type { NextRequest } from "next/server";
import { registrationRequest } from "@/features/registration/api";
export async function POST(request:NextRequest,{params}:{params:Promise<{requestId:string}>}) { return registrationRequest(request,"approve",(await params).requestId); }
