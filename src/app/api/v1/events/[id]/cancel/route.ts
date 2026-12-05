import { NextRequest } from "next/server";
import { eventRequest } from "@/features/events/api";
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) { return eventRequest(request,"cancel",(await context.params).id); }
