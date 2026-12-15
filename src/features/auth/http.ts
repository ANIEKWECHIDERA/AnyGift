import "server-only";
import { NextRequest, NextResponse } from "next/server";

export function privateResponse<T extends NextResponse>(response: T): T {
  response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}
export function sameOrigin(request: NextRequest): boolean {
  try {
    const supplied = request.headers.get("origin");
    if (!supplied) return false;
    const origin = new URL(supplied);
    // Next can normalise its internal request URL to localhost even when the
    // browser uses 127.0.0.1. Compare the actual HTTP Host, never forwarded-host.
    return supplied === origin.origin && origin.host === request.headers.get("host") &&
      origin.protocol === request.nextUrl.protocol &&
      !["cross-site", "none"].includes(request.headers.get("sec-fetch-site") ?? "");
  } catch { return false; }
}
export async function readBody(request: NextRequest, maxBytes = 2048, strictUtf8 = false): Promise<Record<string, unknown> | null> {
  if (!sameOrigin(request) || request.headers.get("content-type")?.split(";")[0] !== "application/json") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: strictUtf8 }).decode(bytes));
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
}
export function failure(message: string, status: number, retry = false) {
  const response = privateResponse(NextResponse.json({ error: message }, { status }));
  if (retry) response.headers.set("Retry-After", "60");
  return response;
}
