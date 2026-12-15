import {NextRequest} from "next/server";
import {disclosureRequest} from "@/features/draw/disclosure-api";
export const runtime="nodejs";
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){return disclosureRequest(request,(await params).id,"disclose");}
