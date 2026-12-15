import type { NextRequest } from "next/server";
import { messagingRequest } from "@/features/messaging/api";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const p=await params;return messagingRequest(request,p.id,"discovery");
}
