import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { status } from "../../scripts/supabase-local.mjs";

test("local Auth API and REST enforce identity initialisation and access controls", async (t) => {
  const values = status();
  const url = new URL(values.API_URL);
  assert.equal(url.protocol, "http:");
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "integration tests must target loopback");
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  // Privileged key is read in memory only for synthetic fixtures/cleanup.
  // This module is never imported into the application or a browser bundle.
  const admin = createClient(url.origin, values.SECRET_KEY || values.SERVICE_ROLE_KEY, options);
  const publicKey = values.PUBLISHABLE_KEY || values.ANON_KEY;
  const remaining = new Set();
  const password = `${randomUUID()}-Aa1!`;
  const users = [];
  try {
    for (const suffix of ["a", "b"]) {
      const email = `identity-${randomUUID()}-${suffix}@example.test`;
      const result = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: "Metadata must not initialise fields", role: "admin", account_status: "suspended", email_verified_at: "2026-01-01", email_consent_at: "2026-01-01" },
      });
      if (result.data.user?.id) remaining.add(result.data.user.id);
      assert.ifError(result.error);
      assert.ok(result.data.user?.id);
      users.push({ id: result.data.user.id, email });
    }
    const [a, b] = users;
    await t.test("Auth creates safe application rows without deriving notification consent", async () => {
      for (const user of users) {
        const profile = await admin.from("profiles").select("*").eq("id", user.id).single();
        const contact = await admin.from("contact_preferences").select("*").eq("user_id", user.id).single();
        assert.ifError(profile.error);
        assert.ifError(contact.error);
        assert.equal(profile.data.full_name, null);
        assert.equal(profile.data.account_status, "active");
        assert.equal(profile.data.theme_preference, "system");
        assert.equal(profile.data.timezone, "UTC");
        assert.equal(contact.data.preferred_channel, "in_app");
        for (const field of ["whatsapp_number", "notification_email", "whatsapp_verified_at", "email_verified_at", "whatsapp_consent_at", "email_consent_at", "consent_version"]) {
          assert.equal(contact.data[field], null, `${field} must not be inferred from Auth`);
        }
      }
    });

    const client = createClient(url.origin, publicKey, options);
    const login = await client.auth.signInWithPassword({ email: a.email, password });
    assert.ifError(login.error);
    assert.equal(login.data.user?.id, a.id);
    await t.test("a real Auth-issued JWT limits REST reads and editable profile updates", async () => {
      const profiles = await client.from("profiles").select("id");
      const contacts = await client.from("contact_preferences").select("user_id");
      assert.ifError(profiles.error);
      assert.ifError(contacts.error);
      assert.deepEqual(profiles.data, [{ id: a.id }]);
      assert.deepEqual(contacts.data, [{ user_id: a.id }]);
      const own = await client.from("profiles").update({ full_name: "Fictional Identity A", theme_preference: "light" }).eq("id", a.id).select("id,full_name");
      assert.ifError(own.error);
      assert.deepEqual(own.data, [{ id: a.id, full_name: "Fictional Identity A" }]);
      const other = await client.from("profiles").update({ full_name: "Forbidden" }).eq("id", b.id).select("id");
      assert.ifError(other.error);
      assert.deepEqual(other.data, []);
    });

    await t.test("REST denies protected changes, upserts and anonymous reads", async () => {
      const results = [
        await client.from("profiles").update({ account_status: "active" }).eq("id", a.id),
        await client.from("profiles").update({ updated_at: new Date().toISOString() }).eq("id", a.id),
        await client.from("profiles").upsert({ id: a.id, full_name: "Bypass" }),
        await client.from("profiles").delete().eq("id", a.id),
        await client.from("contact_preferences").update({ email_verified_at: new Date().toISOString() }).eq("user_id", a.id),
        await client.from("contact_preferences").update({ notification_email: "forbidden@example.test" }).eq("user_id", a.id),
      ];
      for (const result of results) assert.equal(result.error?.code, "42501");
      const anonymous = createClient(url.origin, publicKey, options);
      for (const table of ["profiles", "contact_preferences"]) {
        const result = await anonymous.from(table).select("*");
        assert.equal(result.error?.code, "42501");
      }
    });

    await t.test("authorised Auth deletion removes both application rows", async () => {
      for (const { id } of users) {
        const deletion = await admin.auth.admin.deleteUser(id);
        assert.ifError(deletion.error);
        remaining.delete(id);
        for (const [table, column] of [["profiles", "id"], ["contact_preferences", "user_id"]]) {
          const result = await admin.from(table).select(column).eq(column, id);
          assert.ifError(result.error);
          assert.deepEqual(result.data, []);
        }
      }
    });
  } finally {
    for (const id of remaining) {
      const result = await admin.auth.admin.deleteUser(id);
      assert.ifError(result.error);
    }
  }
});
