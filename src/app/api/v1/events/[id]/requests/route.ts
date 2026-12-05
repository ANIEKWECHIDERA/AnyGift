import type { NextRequest } from "next/server";
import { registrationRequest } from "@/features/registration/api";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}) { return registrationRequest(request,"requests",(await params).id); }
