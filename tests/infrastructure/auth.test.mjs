import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validEmail, validCode, returnPath, profileAccess } from "../../src/features/auth/validation.ts";
import { verifyLocalAuthSettings } from "../../scripts/supabase-auth.mjs";

test("auth destination allowlist rejects external, encoded and malformed paths", () => {
  assert.equal(returnPath("/create"), "/create");
  for (const path of [undefined, null, [], {}, "https://example.test", "//example.test", "/%2fexample.test", "%2Fcreate", "/create?x=1", "/create#x", "/create/", "\\\\example.test", "/dashboard%0a", "/create\n"]) assert.equal(returnPath(path), "/dashboard");
});
test("email validation rejects control characters and code validation preserves leading zeroes", () => {
  assert.equal(validEmail("fictional@example.test"), true);
  for (const email of [undefined, "broken", "a@b", "a\n@example.test", "a b@example.test", "x".repeat(255)+"@example.test"]) assert.equal(validEmail(email), false);
  assert.equal(validCode("012345"), true);
  for (const code of [123456, "12345", "1234567", "12345a", "123456\n"]) assert.equal(validCode(code), false);
});
test("OTP templates and provider throttles are configured without delivery integrations", () => {
  const config = JSON.parse(readFileSync(new URL("../../supabase/config.jsonc", import.meta.url), "utf8"));
  for (const name of ["confirmation", "magic_link"]) {
    assert.equal(config.auth.email.template[name].content_path,"./supabase/templates/email-otp.html");
  }
  const template = readFileSync(new URL("../../supabase/templates/email-otp.html", import.meta.url),"utf8");
  assert.ok(template.includes("{{ .Token }}"));
  assert.ok(!template.includes(".ConfirmationURL"));
  assert.equal(config.auth.rate_limit.sign_in_sign_ups,30);
  assert.equal(config.auth.rate_limit.token_verifications,30);
});
test("profile authorisation fails closed for missing rows, failed lookups and unexpected statuses", () => {
  assert.equal(profileAccess(null, false), "unavailable");
  assert.equal(profileAccess({ account_status: "active" }, true), "unavailable");
  for (const account_status of ["suspended", "deletion_pending", "unexpected"]) assert.equal(profileAccess({ account_status }, false), "restricted");
  assert.equal(profileAccess({ account_status: "active" }, false), "active");
});
test("runtime Auth verification detects unsafe drift and reports the local Mailpit hourly override", () => {
  const environment = Object.entries({
    GOTRUE_MAILER_OTP_EXP: "600", GOTRUE_MAILER_OTP_LENGTH: "6",
    GOTRUE_RATE_LIMIT_OTP: "30", GOTRUE_RATE_LIMIT_VERIFY: "30",
    GOTRUE_RATE_LIMIT_SMS_SENT: "0", GOTRUE_JWT_EXP: "3600",
    GOTRUE_MAILER_AUTOCONFIRM: "false", GOTRUE_DISABLE_SIGNUP: "false",
    GOTRUE_SMTP_HOST: "supabase_inbucket_anygift", GOTRUE_SMTP_PORT: "1025",
    GOTRUE_SMTP_MAX_FREQUENCY: "1m0s", GOTRUE_RATE_LIMIT_EMAIL_SENT: "360000",
  }).map(([name,value]) => `${name}=${value}`);
  assert.equal(verifyLocalAuthSettings(environment).hourlyEmailLimit, 360000);
  assert.throws(() => verifyLocalAuthSettings(environment.filter((entry) => !entry.startsWith("GOTRUE_RATE_LIMIT_VERIFY="))));
  assert.throws(() => verifyLocalAuthSettings(environment.map((entry) => entry.startsWith("GOTRUE_SMTP_HOST=") ? "GOTRUE_SMTP_HOST=external.example" : entry)));
  assert.throws(() => verifyLocalAuthSettings(undefined));
});
