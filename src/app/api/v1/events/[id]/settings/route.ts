import { NextRequest } from "next/server";
import { eventRequest } from "@/features/events/api";
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) { return eventRequest(request,"settings",(await context.params).id); }
