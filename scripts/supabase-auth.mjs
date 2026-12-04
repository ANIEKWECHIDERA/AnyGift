// Read only named, non-secret Auth settings; never serialize container Env.
export function verifyLocalAuthSettings(environment) {
  const expected = {
    GOTRUE_MAILER_OTP_EXP: "600", GOTRUE_MAILER_OTP_LENGTH: "6",
    GOTRUE_RATE_LIMIT_OTP: "30", GOTRUE_RATE_LIMIT_VERIFY: "30",
    GOTRUE_RATE_LIMIT_SMS_SENT: "0", GOTRUE_JWT_EXP: "3600",
    GOTRUE_MAILER_AUTOCONFIRM: "false", GOTRUE_DISABLE_SIGNUP: "false",
    GOTRUE_SMTP_HOST: "supabase_inbucket_anygift", GOTRUE_SMTP_PORT: "1025",
  };
  const read = (name) => environment?.find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1);
  if (Object.entries(expected).some(([name, value]) => read(name) !== value) ||
      !["60s", "1m0s"].includes(read("GOTRUE_SMTP_MAX_FREQUENCY"))) {
    throw new Error("Running Auth OTP, throttle or local-only mail settings differ from the approved configuration.");
  }
  const hourlyEmailLimit = Number(read("GOTRUE_RATE_LIMIT_EMAIL_SENT"));
  // CLI 3.5 built-in Mailpit overrides email_sent to 360000. Retain the
  // effective OTP/verification IP limits, and report this local-only deviation.
  if (![30, 360000].includes(hourlyEmailLimit)) throw new Error("Unexpected local Auth hourly email limit; review the CLI runtime configuration.");
  return { hourlyEmailLimit };
}
