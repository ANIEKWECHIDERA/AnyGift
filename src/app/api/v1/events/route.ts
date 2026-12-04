import { NextRequest } from "next/server";
import { eventRequest } from "@/features/events/api";
export const GET = (request: NextRequest) => eventRequest(request,"list");
export const POST = (request: NextRequest) => eventRequest(request,"create");
