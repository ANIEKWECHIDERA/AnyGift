import assert from "node:assert/strict";
import test from "node:test";
import { validateProfile, initials } from "../../src/features/account/validation.ts";
import { returnPath } from "../../src/features/auth/validation.ts";

test("account profile validation permits Unicode, optional names and canonical IANA identifiers", () => {
  const value = validateProfile({ full_name: "  Fictional 李 O’Connor  ", timezone: "Asia/Tokyo", preferred_locale: "en" });
  assert.deepEqual(value.data, { full_name: "Fictional 李 O’Connor", timezone: "Asia/Tokyo", preferred_locale: "en" });
  assert.equal(validateProfile({ full_name: "  ", timezone: "UTC", preferred_locale: "en" }).data.full_name, null);
  assert.equal(validateProfile({ full_name: "𐐀".repeat(200), timezone: "UTC", preferred_locale: "en" }).data.full_name.length, 400);
  assert.equal(validateProfile({ full_name: null, timezone: "US/Eastern", preferred_locale: "en" }).data.timezone, "America/New_York");
});
test("profile updates reject unknown/protected fields, malformed names, timezones and unsupported languages", () => {
  const valid = { full_name: "Fictional giver", timezone: "UTC", preferred_locale: "en" };
  for (const field of ["id", "user_id", "account_status", "created_at", "updated_at", "avatar_path", "theme_preference", "email_verified_at", "email_consent_at", "email"]) assert.ok(validateProfile({ ...valid, [field]: "forbidden" }).errors);
  for (const full_name of ["x".repeat(201), "Name"+String.fromCharCode(10), {}, 17, undefined]) assert.ok(validateProfile({ ...valid, full_name }).errors);
  for (const timezone of ["Mars/Olympus", "", "utc", "Africa/lagos ", "https://example.test", null]) assert.ok(validateProfile({ ...valid, timezone }).errors);
  assert.ok(validateProfile({ ...valid, preferred_locale: "fr" }).errors);
  assert.ok(validateProfile(null).errors);
});
test("initials are safe text and account return destinations use exact paths only", () => {
  assert.equal(initials(null), "AG");
  assert.equal(initials("Fictional 李"), "F李");
  for (const path of ["/account/profile", "/account/settings"]) assert.equal(returnPath(path), path);
  for (const path of ["/account/profile?user=other", "/account/settings/", "/account/%73ettings", "//example.test/account/profile", "/account/profile#x"]) assert.equal(returnPath(path), "/dashboard");
});
