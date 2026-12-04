import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import test from "node:test";
import { chromium } from "@playwright/test";
import { localAuth } from "../support/local-auth.mjs";

test("the genuine branded email renders through Mailpit; saved preview redacts the live code", async () => {
  const fixture = localAuth();
  let browser;
  try {
    const email = fixture.email();
    const sent = await fixture.publicClient().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    assert.ok(!sent.error, "Genuine email request succeeded");
    const token = await fixture.code(email);
    const search = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const id = search.messages[0]?.ID;
    assert.ok(id, "Owned email exists in Mailpit");
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 640, height: 700 } });
    // No tracing, automatic screenshots or persisted browser/session state.
    await page.goto(`http://127.0.0.1:54324/view/${encodeURIComponent(id)}.html`);
    assert.ok(await page.getByRole("heading", { name: "AnyGift", exact: true }).isVisible());
    const code = page.locator("#verification-code");
    assert.ok((await code.textContent())?.trim() === token, "Mailpit renders the genuine code (value redacted)");
    await code.evaluate((node) => { node.textContent = "••••••"; });
    assert.ok(!(await page.content()).includes(token), "The preview is safe before taking any screenshot");
    await mkdir("test-results", { recursive: true });
    await page.screenshot({ path: "test-results/email-template-redacted.png", fullPage: true });
  } finally {
    await browser?.close();
    await fixture.cleanup();
  }
});
