import { createHash } from "node:crypto";
export function tokenHash(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const bytes = Buffer.from(token,"base64url");
  return bytes.length === 32 && bytes.toString("base64url") === token ? createHash("sha256").update(token).digest("hex") : null;
}
/** Bounded per-process defence in depth, not a distributed production limiter. */
export function createPreviewGuard() {
  let start = 0, total = 0;
  const hashes = new Map<string, number>();
  return (hash: string | null, now = Date.now()) => {
    if (now - start >= 60_000) { start = now; total = 0; hashes.clear(); }
    total++;
    if (total > 120) return false;
    if (!hash) return true;
    const count = (hashes.get(hash) || 0) + 1;
    hashes.set(hash,count);
    return count <= 30;
  };
}
