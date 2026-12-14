import {NextRequest} from "next/server";
import {assignmentRequest} from "@/features/draw/assignment-api";
export const runtime="nodejs";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){return assignmentRequest(request,(await params).id,true);}
