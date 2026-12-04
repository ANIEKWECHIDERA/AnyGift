export function validateSupabaseConfig(url: string | undefined, key: string | undefined) {
  if (!url || !key) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY before creating a Supabase client.");
  }
  let parsed: URL;
  try { parsed = new URL(url); } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid Supabase HTTP(S) URL.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if ((parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be an HTTPS origin, or an HTTP loopback origin for development.");
  }

  // Only public keys belong in these utilities. Legacy local CLI anon JWTs
  // remain compatible; inspect the role so a service-role JWT is rejected.
  let publicKey = /^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
  if (!publicKey && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) {
    try {
      const payload = key.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
      const claims: unknown = JSON.parse(atob(payload));
      publicKey = typeof claims === "object" && claims !== null && "role" in claims && claims.role === "anon";
    } catch { publicKey = false; }
  }
  if (!publicKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must contain a publishable key or a legacy anon JWT, never a privileged key.");
  }
  return { url: parsed.origin, publishableKey: key };
}

export function getSupabaseConfig() {
  // Static references are required for Next.js browser environment inlining.
  return validateSupabaseConfig(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
