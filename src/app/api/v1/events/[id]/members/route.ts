import { NextRequest } from "next/server";
import { eventRequest } from "@/features/events/api";
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) { return eventRequest(request,"members",(await context.params).id); }
