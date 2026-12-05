import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";

export type Invitation = {
  id: string; event_id: string; invitation_type: "general" | "individual";
  invitee_name: string | null; invitee_phone: string | null; invitee_email: string | null;
  delivery_channel: "copy" | "manual_whatsapp" | "manual_email";
  status: "active" | "expired" | "revoked" | "claimed" | "declined";
  effective_status: string; expires_at: string; revoked_at: string | null;
  created_at: string; updated_at: string; version: number; replaces_invitation_id: string | null;
};
export type InvitationConfig = {
  invitation_type: "general" | "individual"; invitee_name: string | null;
  invitee_phone: string | null; invitee_email: string | null;
  delivery_channel: Invitation["delivery_channel"]; expiry_days: number;
};
export type Issuance = { invitation: Invitation; link: string | null; replayed: boolean };
export function normalizePhone(value: string, country: CountryCode) {
  try {
    const number = parsePhoneNumberFromString(value.trim(), { defaultCountry: country, extract: false });
    return number?.isValid() && !number.ext ? number.number as string : null;
  } catch { return null; }
}
export function normalizeInviteEmail(value: unknown) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  // Same canonicalisation and syntax as email OTP; no provider alias merging.
  return email.length <= 254 && /^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(email) ? email : null;
}
export function checkedInvitation(value: unknown): InvitationConfig | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(k => !["invitation_type","invitee_name","invitee_phone","invitee_email","delivery_channel","expiry_days"].includes(k))) return null;
  if (!["general","individual"].includes(String(v.invitation_type)) || !["copy","manual_whatsapp","manual_email"].includes(String(v.delivery_channel)) ||
    !Number.isInteger(v.expiry_days) || Number(v.expiry_days) < 1 || Number(v.expiry_days) > 90) return null;
  const name = v.invitee_name == null ? null : typeof v.invitee_name === "string" ? v.invitee_name.trim() || null : undefined;
  if (name === undefined || (name && ([...name].length > 200 || /[\x00-\x1f\x7f]/.test(name)))) return null;
  const phone = v.invitee_phone == null ? null : typeof v.invitee_phone === "string" ? normalizePhone(v.invitee_phone,"NG") : undefined;
  const email = v.invitee_email == null ? null : normalizeInviteEmail(v.invitee_email);
  if (v.invitee_phone != null && !phone || v.invitee_email != null && !email) return null;
  if (v.invitation_type === "general" ? (name !== null || phone !== null || email !== null) : Number(!!phone)+Number(!!email)!==1) return null;
  if (v.invitation_type === "individual" && (v.delivery_channel === "manual_whatsapp" && !phone || v.delivery_channel === "manual_email" && !email)) return null;
  return { invitation_type: v.invitation_type as InvitationConfig["invitation_type"], invitee_name: name, invitee_phone: phone ?? null, invitee_email: email,
    delivery_channel: v.delivery_channel as InvitationConfig["delivery_channel"], expiry_days: Number(v.expiry_days) };
}
export function invitationMessage(name: string | null, link: string, invitee: string | null = null) {
  return `${invitee ? `Hi ${invitee}, ` : ""}you're invited to ${name || "a gift exchange"} on AnyGift. View the event: ${link}\nInvitation access is separate from signing in. General and email invitations support verified email registration. Phone claiming requires future phone verification.`;
}
export function whatsappUrl(message: string, phone: string | null) {
  return `https://wa.me/${phone ? phone.replace(/^\+/,"") : ""}?text=${encodeURIComponent(message)}`;
}
export function mailtoUrl(message: string, email: string | null) {
  return `mailto:${email ? encodeURIComponent(email) : ""}?subject=${encodeURIComponent("You're invited to a gift exchange")}&body=${encodeURIComponent(message)}`;
}
