import type { NextRequest } from "next/server";
import { messagingRequest } from "@/features/messaging/api";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string;perspective:string}>}){
 const p=await params;return messagingRequest(request,p.id,"first",p.perspective);
}
