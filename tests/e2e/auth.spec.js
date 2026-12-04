import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { localAuth } from "../support/local-auth.mjs";

// Real codes/session material stay in process memory. Never retain traces,
// videos, automatic failure screenshots, or code-filled screenshots here.
test.use({ trace: "off", screenshot: "off", video: "off" });
test.describe.configure({ mode: "serial" });
let fixture;
let email;
let userId;
let signedInCookies;
let firstSent;
const origin = "http://127.0.0.1:3100";
const headers = { origin };

test.beforeAll(() => { fixture = localAuth(); email = fixture.email(); });
test.afterAll(async () => { if (fixture) await fixture.cleanup(); });
test.afterEach(async ({ page }) => {
  // Clear before failure-context generation as an extra protection beyond
  // disabling traces/screenshots. Do not retain a live code in a DOM snapshot.
  await page.locator("#auth-code").evaluateAll((nodes) => nodes.forEach((node) => { node.value = ""; })).catch(() => {});
});

async function pasteCode(page, token) {
  try {
    await page.getByLabel("Verification code", { exact: true }).evaluate((input, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, token);
  } catch { throw new Error("Could not enter the verification code (value redacted)"); }
}
function session(cookies) {
  const parts = cookies.filter((cookie) => /^sb-.*-auth-token(?:\.\d+)?$/.test(cookie.name)).sort((a,b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const value = parts.map((cookie) => cookie.value).join("");
  if (!value.startsWith("base64-")) throw new Error("Expected an SSR session cookie (contents redacted)");
  return JSON.parse(Buffer.from(value.slice(7), "base64url").toString());
}
async function scan(page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
}
async function layouts(page, name, testInfo) {
  for (const theme of ["light", "dark"]) {
    await page.getByLabel("Appearance").selectOption(theme);
    for (const width of [280,320,390,768,1024,1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    }
    await page.setViewportSize({ width: 390, height: 900 });
    await scan(page);
    await page.screenshot({ path: testInfo.outputPath(`${name}-${theme}.png`), fullPage: true });
  }
}

test("public routes, protected redirects, malformed requests and cross-origin protection", async ({ page, request }) => {
  for (const path of ["/dashboard", "/create"]) {
    await page.goto(path); await expect(page).toHaveURL(/\/sign-in\?next=/);
  }
  for (const path of ["/", "/join", "/privacy", "/terms"]) {
    const response = await page.goto(path); expect(response.status()).toBe(200); await expect(page).toHaveURL(path);
  }
  const bad = await request.post("/auth/request-code", { headers, data: { email: "malformed" } });
  expect(bad.status()).toBe(400);
  expect(bad.headers()["cache-control"]).toContain("no-store");
  const cross = await request.post("/auth/request-code", { headers: { origin: "https://untrusted.example" }, data: { email } });
  expect(cross.status()).toBe(400);
  expect((await request.post("/auth/sign-out", { headers: { origin: "https://untrusted.example" } })).status()).toBe(403);
  expect((await request.post("/auth/verify-code", { headers, data: { email, code: "12" } })).status()).toBe(400);
  expect((await request.post("/auth/request-code", { headers, data: { email, excess: "x".repeat(3000) } })).status()).toBe(400);
});

test("genuine new-user OTP, branded Mailpit email, invalid/consumed code, accessible UI and safe defaults", async ({ page, context, request }, testInfo) => {
  await page.goto("/sign-in?next=%2Fcreate");
  await layouts(page, "sign-in", testInfo);
  await page.getByLabel("Email address").focus();
  await page.keyboard.insertText(email);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Continue with email" })).toBeFocused();
  firstSent = Date.now();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const input = page.getByLabel("Verification code", { exact: true });
  await expect(input).toHaveAttribute("type", "text");
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await expect(input).toHaveAttribute("autocomplete", "one-time-code");
  await expect(page.getByRole("button", { name: /Resend code in/ })).toBeDisabled();
  // Synthetic input exercises paste/leading zeroes only, never authentication.
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => navigator.clipboard.writeText("012345"));
  await input.focus();
  await page.keyboard.press("ControlOrMeta+V");
  expect(await input.evaluate((node) => node.value === "012345")).toBe(true);
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await input.fill("");
  await layouts(page, "verification", testInfo);
  const token = await fixture.code(email);
  const wrong = `${(Number(token[0]) + 1) % 10}${token.slice(1)}`;
  await pasteCode(page, wrong);
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.locator("#auth-error")).toContainText("invalid or has expired");
  await expect(input).toHaveValue("");
  const cooldown = await request.post("/auth/request-code", { headers, data: { email } });
  expect(cooldown.status()).toBe(429);
  expect(cooldown.headers()["retry-after"]).toBe("60");
  await pasteCode(page, token);
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL("/create");
  await expect(page.getByRole("heading", { name: "Create a gift exchange", exact: true })).toBeVisible();
  signedInCookies = await context.cookies();
  const identity = session(signedInCookies);
  userId = identity.user.id;
  const profile = await fixture.admin.from("profiles").select("*").eq("id", userId).single();
  const contact = await fixture.admin.from("contact_preferences").select("*").eq("user_id", userId).single();
  expect(!profile.error && !contact.error).toBe(true);
  expect(profile.data.account_status).toBe("active"); expect(profile.data.full_name).toBeNull();
  expect(profile.data.theme_preference).toBe("system");
  for (const field of ["notification_email", "email_verified_at", "email_consent_at", "whatsapp_verified_at", "whatsapp_consent_at", "consent_version"]) expect(contact.data[field]).toBeNull();
  expect(contact.data.preferred_channel).toBe("in_app");
  const replay = await request.post("/auth/verify-code", { headers, data: { email, code: token } });
  expect(replay.status()).toBe(400);
  await page.goto("/dashboard"); await expect(page.getByRole("heading", { name: "My Events" })).toBeVisible();
  await layouts(page, "workspace", testInfo);
  await page.reload(); await expect(page).toHaveURL("/dashboard");
  await page.goto("/join"); await expect(page).toHaveURL("/join");
  await page.goto("/dashboard"); await expect(page.getByRole("heading", { name: "My Events" })).toBeVisible();
  for (const next of ["https://example.test", "//example.test", "%2f%2fexample.test", "/create%0a", "/%5cexample.test"]) {
    await page.goto(`/sign-in?next=${encodeURIComponent(next)}`); await expect(page).toHaveURL("/dashboard");
  }
});

test("real session refresh rotates credentials through Proxy, preserves cookies and no-store on redirects", async ({ page, context }) => {
  const before = session(signedInCookies);
  const expiredMetadata = { ...before, expires_at: Math.floor(Date.now()/1000)-60 };
  // Supported SDK refresh trigger: only editable storage expiry metadata is
  // aged. The actual provider-issued JWT and refresh token remain untouched.
  const parts = signedInCookies.filter((cookie) => /^sb-.*-auth-token(?:\.\d+)?$/.test(cookie.name));
  await context.clearCookies();
  const name = parts[0].name.replace(/\.\d+$/, "");
  await context.addCookies([{ name, value: `base64-${Buffer.from(JSON.stringify(expiredMetadata)).toString("base64url")}`, url: origin, sameSite: "Lax" }]);
  const response = await page.goto("/sign-in");
  await expect(page).toHaveURL("/dashboard");
  expect(response.headers()["cache-control"]).toContain("no-store");
  const redirected = await response.request().redirectedFrom()?.response();
  expect(!!redirected).toBe(true);
  expect(redirected.headers()["cache-control"]).toContain("no-store");
  expect(typeof (await redirected.allHeaders())["set-cookie"] === "string").toBe(true);
  const afterCookies = await context.cookies();
  const after = session(afterCookies);
  expect(after.refresh_token !== before.refresh_token).toBe(true);
  expect(after.expires_at > Math.floor(Date.now()/1000)).toBe(true);
  expect(after.user.id === userId).toBe(true);
  await page.reload(); await expect(page.getByRole("heading", { name: "My Events" })).toBeVisible();
  signedInCookies = afterCookies;
});

test("suspended, deletion-pending and missing profiles fail closed; direct REST writes stay denied", async ({ page, context }) => {
  await context.addCookies(signedInCookies);
  const identity = session(signedInCookies);
  const client = fixture.publicClient();
  const loaded = await client.auth.setSession({ access_token: identity.access_token, refresh_token: identity.refresh_token });
  expect(!loaded.error).toBe(true);
  for (const status of ["suspended", "deletion_pending"]) {
    expect(!(await fixture.admin.from("profiles").update({ account_status: status }).eq("id", userId)).error).toBe(true);
    for (const path of ["/dashboard", "/create", "/sign-in"]) {
      await page.goto(path); await expect(page).toHaveURL("/account/restricted");
      await expect(page.getByRole("heading", { name: "Account access restricted" })).toBeVisible();
    }
    const denied = await client.from("profiles").update({ full_name: "Forbidden" }).eq("id", userId).select("id");
    expect(!denied.error && denied.data.length === 0).toBe(true);
    expect((await client.from("profiles").update({ account_status: "active" }).eq("id", userId)).error?.code).toBe("42501");
    expect((await client.from("profiles").select("id").eq("id", userId)).data.length).toBe(1);
  }
  const original = await fixture.admin.from("profiles").select("*").eq("id", userId).single();
  const contacts = await fixture.admin.from("contact_preferences").select("*").eq("user_id", userId).single();
  try {
    expect(!(await fixture.admin.from("profiles").delete().eq("id", userId)).error).toBe(true);
    await page.goto("/dashboard"); await expect(page).toHaveURL("/account/restricted");
    await expect(page.getByRole("heading", { name: "Account access unavailable" })).toBeVisible();
    expect(!(await fixture.admin.from("profiles").insert({ ...original.data, account_status: "active" })).error).toBe(true);
    expect(!(await fixture.admin.from("contact_preferences").insert(contacts.data)).error).toBe(true);
  } finally {
    await fixture.admin.from("profiles").upsert({ ...original.data, account_status: "active" });
  }
  await page.goto("/dashboard"); await expect(page).toHaveURL("/dashboard");
});

test("local sign-out clears cookies, preserves rows and denies normal back/refresh navigation", async ({ page, context }) => {
  await context.addCookies(signedInCookies);
  await page.goto("/dashboard");
  expect(!(await fixture.admin.from("profiles").update({ account_status: "suspended" }).eq("id", userId)).error).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Account access restricted" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL("/");
  expect((await context.cookies()).some((cookie) => /^sb-.*-auth-token(?:\.\d+)?$/.test(cookie.name))).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.reload(); await expect(page).toHaveURL(/\/sign-in/);
  for (const route of ["/dashboard", "/create"]) { await page.goto(route); await expect(page).toHaveURL(/\/sign-in/); }
  expect((await fixture.admin.from("profiles").select("id").eq("id",userId)).data.length).toBe(1);
  expect((await fixture.admin.from("contact_preferences").select("user_id").eq("user_id",userId)).data.length).toBe(1);
  expect(!(await fixture.admin.from("profiles").update({ account_status: "active" }).eq("id", userId)).error).toBe(true);
});

test("returning-user OTP retains the same identity and existing profile/contact data", async ({ page }) => {
  test.setTimeout(100_000);
  const updated = await fixture.admin.from("profiles").update({ full_name: "Fictional returning giver", theme_preference: "dark" }).eq("id", userId);
  expect(!updated.error).toBe(true);
  const profile = (await fixture.admin.from("profiles").select("*").eq("id", userId).single()).data;
  const contacts = (await fixture.admin.from("contact_preferences").select("*").eq("user_id", userId).single()).data;
  const wait = Math.max(0, firstSent + 61_000 - Date.now());
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  const sent = Date.now();
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const token = await fixture.code(email, sent-1000);
  await pasteCode(page, token); await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL("/dashboard");
  await expect(page.getByText("Welcome back, Fictional returning giver.", { exact: false })).toBeVisible();
  expect((await fixture.admin.from("profiles").select("*").eq("id",userId).single()).data).toEqual(profile);
  expect((await fixture.admin.from("contact_preferences").select("*").eq("user_id",userId).single()).data).toEqual(contacts);
  await page.getByRole("button", { name: "Sign out", exact: true }).click(); await expect(page).toHaveURL("/");
});

test("change email and network/rate-limit error states remain accessible without simulated auth success", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.route("**/auth/request-code", (route) => route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "Please wait before requesting another code." }) }));
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.locator("#auth-error")).toContainText("Please wait");
  await page.unroute("**/auth/request-code");
  await page.route("**/auth/request-code", (route) => route.abort("failed"));
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.locator("#auth-error")).toContainText("couldn’t reach");
  await scan(page);
  await page.unroute("**/auth/request-code");
  // Use a fresh fictional address to exercise a real challenge then change it.
  await page.getByLabel("Email address").fill(fixture.email());
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.getByRole("button", { name: "Change email" }).click();
  await expect(page.getByLabel("Email address")).toBeFocused();
  await expect(page.getByLabel("Verification code", { exact: true })).toHaveCount(0);
});
