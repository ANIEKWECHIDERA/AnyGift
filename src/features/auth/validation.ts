export const RESEND_SECONDS = 60;
export function returnPath(value: unknown): "/dashboard" | "/create" {
  return value === "/create" ? "/create" : "/dashboard";
}
export function validEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && /^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(value);
}
export function validCode(value: unknown): value is string {
  return typeof value === "string" && value.length === 6 && /^[0-9]{6}$/.test(value);
}
export function profileAccess(profile: { account_status: string } | null, failed: boolean) {
  if (failed || !profile) return "unavailable" as const;
  return profile.account_status === "active" ? "active" as const : "restricted" as const;
}
