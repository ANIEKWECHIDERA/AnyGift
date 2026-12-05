export const RESEND_SECONDS = 60;
export type ReturnPath = "/dashboard" | "/create" | "/account/profile" | "/account/settings" | "/join/continue" | `/create/${string}` | `/events/${string}`;
export function returnPath(value: unknown): ReturnPath {
  if (value === "/create" || value === "/account/profile" || value === "/account/settings" || value === "/join/continue") return value;
  if (typeof value === "string" && /^\/(create|events)\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return value as ReturnPath;
  if (typeof value === "string" && /^\/events\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/(people(\/(invitations|requests))?|draw|updates|settings)$/i.test(value)) return value as ReturnPath;
  if (typeof value === "string" && /^\/events\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/participant(\/(gifting|chats|profile))?$/i.test(value)) return value as ReturnPath;
  return "/dashboard";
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
