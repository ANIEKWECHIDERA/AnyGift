import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { spawnSync } from "node:child_process";

export function localAuth() {
  // Native Node avoids Playwright's CJS transform of CLI modules/import.meta.
  // Capture sensitive CLI status in memory; never print the subprocess output.
  const result = spawnSync(process.execPath, ["--input-type=module", "--eval", "import { status } from './scripts/supabase-local.mjs'; process.stdout.write(JSON.stringify(status()));"], { encoding: "utf8", windowsHide: true });
  if (result.status !== 0) throw new Error("Could not inspect local-only Supabase fixture configuration");
  const values = JSON.parse(result.stdout);
  const url = new URL(values.API_URL);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "Auth fixtures require loopback");
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const key = values.PUBLISHABLE_KEY || values.ANON_KEY;
  // Node test fixtures only. Never imported by application code.
  const admin = createClient(url.origin, values.SECRET_KEY || values.SERVICE_ROLE_KEY, options);
  const emails = new Set();
  const messages = new Set();
  function email() {
    const value = `otp-${randomUUID()}@example.test`;
    emails.add(value); return value;
  }
  async function code(address, after = 0) {
    assert.ok(emails.has(address), "Only owned test addresses may be searched");
    for (let attempt = 0; attempt < 60; attempt++) {
      const response = await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`);
      if (!response.ok) throw new Error("Local Mailpit search failed");
      const result = await response.json();
      for (const item of result.messages ?? []) {
        messages.add(item.ID);
        if (new Date(item.Created).getTime() < after) continue;
        const message = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${encodeURIComponent(item.ID)}`)).json();
        assert.ok(message.Subject.includes("AnyGift"), "The actual email uses the branded subject");
        const match = message.HTML?.match(/id="verification-code"[^>]*>\s*([0-9]{6})\s*</);
        if (!match) throw new Error("The actual branded email must contain a six-digit OTP");
        return match[1];
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error("A local OTP email did not arrive within 30 seconds");
  }
  async function cleanup() {
    // Discover only exact, randomly generated fixture emails, including failed
    // requests that created an unconfirmed account before verification.
    const ownedIds = new Set();
    for (let page = 1; ; page++) {
      const result = await admin.auth.admin.listUsers({ page, perPage: 100 });
      assert.ok(!result.error, "Owned fixture lookup succeeded");
      for (const user of result.data.users) {
        if (emails.has(user.email)) {
          ownedIds.add(user.id);
        }
      }
      if (result.data.users.length < 100) break;
    }
    for (const id of ownedIds) {
      const removed = await admin.auth.admin.deleteUser(id);
      assert.ok(!removed.error, "Owned fixture cleanup succeeded");
    }
    // Include all messages addressed to owned fixtures, including resends.
    for (const address of emails) {
      const result = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)).json();
      for (const message of result.messages ?? []) messages.add(message.ID);
    }
    if (messages.size) {
      const removed = await fetch("http://127.0.0.1:54324/api/v1/messages", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ IDs: [...messages] }) });
      assert.ok(removed.ok, "Only owned Mailpit messages were removed");
    }
  }
  return { admin, email, code, cleanup, publicClient: () => createClient(url.origin, key, options) };
}
