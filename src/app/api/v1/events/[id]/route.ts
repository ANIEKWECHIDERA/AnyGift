import { NextRequest } from "next/server";
import { eventRequest } from "@/features/events/api";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: NextRequest, context: Context) { return eventRequest(request,"get",(await context.params).id); }
export async function PATCH(request: NextRequest, context: Context) { return eventRequest(request,"update",(await context.params).id); }
