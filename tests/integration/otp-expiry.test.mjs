import assert from "node:assert/strict";
import test from "node:test";
import { localAuth } from "../support/local-auth.mjs";

test("a genuine local OTP expires after the configured 600 seconds", { timeout: 650_000 }, async () => {
  const fixture = localAuth();
  const email = fixture.email();
  try {
    const client = fixture.publicClient();
    const sent = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    assert.ok(!sent.error, "Real expiry-test email request succeeded");
    const token = await fixture.code(email);
    console.log("Branded local email received; waiting 605 seconds without changing the Auth expiry setting. The code stays in memory.");
    await new Promise((resolve) => setTimeout(resolve, 605_000));
    const result = await client.auth.verifyOtp({ email, token, type: "email" });
    assert.ok(result.error?.code === "otp_expired", "The provider rejected the expired genuine OTP");
    assert.equal(result.data.session, null);
  } finally { await fixture.cleanup(); }
});
