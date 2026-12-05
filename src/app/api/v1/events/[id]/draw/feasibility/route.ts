import {NextRequest} from "next/server";
import {matchingRequest} from "@/features/matching/api";
export const runtime="nodejs";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){return matchingRequest(request,(await params).id,"feasibility");}
