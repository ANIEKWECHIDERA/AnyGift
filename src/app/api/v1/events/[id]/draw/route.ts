import {NextRequest} from "next/server";
import {initiateDraw} from "@/features/draw/api";
export const runtime="nodejs";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){return initiateDraw(request,(await params).id);}
