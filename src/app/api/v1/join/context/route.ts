import type { NextRequest } from "next/server";
import { registrationRequest } from "@/features/registration/api";
export async function POST(request:NextRequest) { return registrationRequest(request,"context"); }
