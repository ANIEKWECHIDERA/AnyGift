import {NextRequest} from "next/server";
import {recipientRequest} from "@/features/draw/recipient-api";
export const runtime="nodejs";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){return recipientRequest(request,(await params).id);}
