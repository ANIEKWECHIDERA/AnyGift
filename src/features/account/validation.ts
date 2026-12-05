export type ProfileFields = { full_name: string | null; timezone: string; preferred_locale: "en" };
export type ProfileErrors = Partial<Record<keyof ProfileFields, string>>;

export function validateProfile(body: Record<string, unknown> | null): { data: ProfileFields; errors?: never } | { data?: never; errors: ProfileErrors } {
  if (!body || Object.keys(body).some((key) => !["full_name", "timezone", "preferred_locale"].includes(key))) {
    return { errors: { full_name: "Submit only name, timezone and language fields." } };
  }
  const errors: ProfileErrors = {};
  let name: string | null = null;
  if (body.full_name !== null && typeof body.full_name !== "string") errors.full_name = "Enter a name or leave it blank.";
  else {
    name = typeof body.full_name === "string" ? body.full_name.trim().normalize("NFC") || null : null;
    if ((name && [...name].length > 200) || (typeof body.full_name === "string" && /[\u0000-\u001f\u007f-\u009f]/.test(body.full_name))) errors.full_name = "Use up to 200 characters without control characters.";
  }
  let timezone = "";
  if (typeof body.timezone === "string" && body.timezone.length <= 100 && /^(UTC|[A-Za-z_]+\/[A-Za-z0-9_+./-]+)$/.test(body.timezone)) {
    try { timezone = new Intl.DateTimeFormat("en", { timeZone: body.timezone }).resolvedOptions().timeZone; } catch { /* Invalid IANA identifier. */ }
  }
  if (!timezone) errors.timezone = "Choose a valid IANA timezone, such as Europe/London or UTC.";
  if (body.preferred_locale !== "en") errors.preferred_locale = "English is the only supported interface language.";
  if (Object.keys(errors).length) return { errors };
  return { data: { full_name: name, timezone, preferred_locale: "en" } };
}

export function initials(name: string | null): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (!parts.length) return "AG";
  return [parts[0], ...(parts.length > 1 ? [parts[parts.length - 1]] : [])].map((part) => [...part][0]).join("").toLocaleUpperCase("en");
}

export function isWorkspacePath(path: string) {
  return ["/dashboard", "/account/profile", "/account/settings", "/create"].includes(path) || (/^\/create\/[0-9a-f-]{36}$/i.test(path) || /^\/events\/[0-9a-f-]{36}(\/(people(\/(invitations|requests))?|participant(\/(gifting|chats|profile))?|draw|updates|settings))?$/i.test(path));
}
