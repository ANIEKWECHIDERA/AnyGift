import {NextRequest} from "next/server";
import {giftingRequest} from "@/features/gifting/api";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){return giftingRequest(request,"indicators",(await params).id);}
