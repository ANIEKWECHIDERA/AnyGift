import {NextRequest} from "next/server";
import {giftingRequest} from "@/features/gifting/api";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){return giftingRequest(request,"get",(await params).id);}
export async function PUT(request:NextRequest,{params}:{params:Promise<{id:string}>}){return giftingRequest(request,"save",(await params).id);}
