import {NextRequest} from "next/server";
import {eventNameRequest} from "@/features/draw/recipient-api";
export const runtime="nodejs";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){return eventNameRequest(request,(await params).id);}
