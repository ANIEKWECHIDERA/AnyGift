import type { NextRequest } from "next/server";
import { registrationRequest } from "@/features/registration/api";
export async function POST(request:NextRequest,{params}:{params:Promise<{memberId:string}>}) { return registrationRequest(request,"withdraw",(await params).memberId); }
