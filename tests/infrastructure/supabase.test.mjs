import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { validateSupabaseConfig } from "../../src/lib/supabase/env.ts";
import { createCookieMethods } from "../../src/lib/supabase/cookies.ts";

const config = JSON.parse(readFileSync(new URL("../../supabase/config.jsonc", import.meta.url), "utf8"));
const syntheticPublicKey = "sb_publishable_synthetic_test_value";
const jwt = (role) => `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.synthetic`;

test("local config keeps email verification and OTP safeguards enabled", () => {
  assert.equal(config.auth.site_url, "http://localhost:3000");
  assert.deepEqual(config.auth.additional_redirect_urls, ["http://127.0.0.1:3000"]);
  assert.equal(config.auth.email.enabled, true);
  assert.equal(config.auth.email.enable_confirmations, true);
  assert.equal(config.auth.email.double_confirm_changes, true);
  assert.equal(config.auth.email.otp_length, 6);
  assert.equal(config.auth.email.otp_expiry, 600);
  assert.equal(config.auth.email.max_frequency, "60s");
  assert.equal(config.local_smtp.enabled, true);
  assert.equal(config.auth.email.smtp, undefined);
});

test("no external identity or phone delivery provider is configured", () => {
  assert.equal(config.auth.sms.enabled, false);
  assert.equal(config.auth.rate_limit.sms_sent, 0);
  assert.equal(config.auth.enable_anonymous_sign_ins, false);
  assert.equal(config.auth.enable_manual_linking, false);
  assert.equal(config.auth.mfa.phone.enroll_enabled, false);
  assert.equal(config.auth.mfa.phone.verify_enabled, false);
  assert.equal(config.auth.external, undefined);
  assert.equal(config.auth.third_party, undefined);
});

test("approved foundation migration scope retains explicit grants and disables seeds", () => {
  assert.deepEqual(config.api.schemas, ["public"]);
  assert.equal(config.api.auto_expose_new_tables, false);
  assert.equal(config.db.migrations.enabled, true);
  assert.equal(config.db.seed.enabled, false);
  assert.deepEqual(config.db.seed.sql_paths, []);
  assert.deepEqual(readdirSync(new URL("../../supabase/migrations/", import.meta.url)).filter((name) => name.endsWith(".sql")), ["20261204154846_identity_foundation.sql", "20261204190000_active_profile_writes.sql", "20261204190001_event_membership_foundation.sql", "20261204190002_event_creation_input_hardening.sql", "20261204203610_event_wizard_operations.sql", "20261204215146_event_management.sql", "20261205002808_invitation_management.sql", "20261205013204_participant_registration.sql", "20261205014112_registration_workspace_views.sql", "20261205015831_registration_secret_proof.sql", "20261205093130_membership_management.sql", "20261205104205_gifting_profile_foundation.sql", "20261205105308_gifting_input_hardening.sql", "20261205110456_gifting_save_type_clarity.sql", "20261205140423_event_preliminary_readiness.sql", "20261205152521_confidential_assignment_foundation.sql", "20261205153854_assignment_validator_lint.sql"]);
});

test("only safe environment placeholders are tracked; local values and private keys are ignored", () => {
  const example = readFileSync(new URL("../../.env.example", import.meta.url), "utf8");
  assert.deepEqual(example.split(/\r?\n/).filter((line) => line && !line.startsWith("#")).map((line) => line.split("=")[0]), ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "APP_BASE_URL", "INVITATION_CONTEXT_SECRET"]);
  const ignored = execFileSync("git", ["check-ignore", ".env.local", "supabase/.temp/example", "supabase/signing_keys.json"], { encoding: "utf8", windowsHide: true }).trim().split(/\r?\n/);
  assert.equal(ignored.length, 3);
  assert.throws(() => execFileSync("git", ["check-ignore", ".env.example"], { stdio: "pipe", windowsHide: true }));
});

test("publishable keys and legacy anon keys are accepted", () => {
  assert.equal(validateSupabaseConfig("http://127.0.0.1:54321", syntheticPublicKey).url, "http://127.0.0.1:54321");
  assert.equal(validateSupabaseConfig("http://localhost:54321", jwt("anon")).publishableKey, jwt("anon"));
});

const rejectedKeys = ["sb_secret_synthetic_test_value", jwt("service_role"), jwt("authenticated"), "not-a-key", "sb_publishable_unsafe\nvalue"];
for (const [index, key] of rejectedKeys.entries()) {
  test(`rejects invalid or privileged key case ${index + 1} without echoing its value`, () => {
    assert.throws(() => validateSupabaseConfig("http://127.0.0.1:54321", key), (error) => {
      assert.ok(!error.message.includes(key));
      return true;
    });
  });
}

test("missing environment values fail only when configuration is requested", () => {
  assert.throws(() => validateSupabaseConfig(undefined, undefined), /Set NEXT_PUBLIC_SUPABASE_URL/);
});

test("rejects malformed URLs, credentials, remote HTTP and unexpected URL components", () => {
  for (const url of ["invalid", "http://project.example.test", "https://user:password@example.test", "https://project.example.test/path", "https://project.example.test?token=test", "https://project.example.test#fragment"]) {
    assert.throws(() => validateSupabaseConfig(url, syntheticPublicKey));
  }
});

test("response cookie writes preserve all options and required cache headers", () => {
  const cookies = [];
  const headers = new Headers();
  const adapter = createCookieMethods(() => [{ name: "existing", value: "synthetic" }], {
    cookies: { set: (...args) => cookies.push(args) },
    headers,
  });
  assert.deepEqual(adapter.getAll(), [{ name: "existing", value: "synthetic" }]);
  const options = { path: "/", sameSite: "lax", maxAge: 0, secure: false };
  const cacheHeaders = { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0", Expires: "0", Pragma: "no-cache" };
  adapter.setAll([{ name: "synthetic-session.0", value: "", options }], cacheHeaders);
  assert.deepEqual(cookies, [["synthetic-session.0", "", options]]);
  for (const [key, value] of Object.entries(cacheHeaders)) assert.equal(headers.get(key), value);
});

test("read-only render context fails explicitly rather than losing refreshed cookies", () => {
  const adapter = createCookieMethods(() => []);
  assert.throws(() => adapter.setAll([], {}), /writable NextResponse/);
});
