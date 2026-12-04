import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { localAuth } from "../support/local-auth.mjs";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.describe.configure({ mode: "serial" });
const origin = "http://127.0.0.1:3100";
const headers = { origin };
const routes = ["/dashboard", "/account/profile", "/account/settings"];
const profileFields = { full_name: "Fictional 李 O’Connor", timezone: "Asia/Tokyo", preferred_locale: "en" };
let fixture, email, userId, cookies, firstSent, otherId;
test.beforeAll(() => { fixture = localAuth(); email = fixture.email(); });
test.afterAll(async () => { if (fixture) await fixture.cleanup(); });
test.afterEach(async ({ page }) => { await page.locator("#auth-code").evaluateAll((nodes) => nodes.forEach((node) => { node.value = ""; })).catch(() => {}); });

function session(values) {
  const value = values.filter((item) => /^sb-.*-auth-token(?:\.\d+)?$/.test(item.name)).sort((a,b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((item) => item.value).join("");
  if (!value.startsWith("base64-")) throw new Error("Missing real SSR session (contents redacted)");
  return JSON.parse(Buffer.from(value.slice(7), "base64url").toString());
}
async function login(page, address) {
  await page.getByLabel("Email address").fill(address);
  const sent = Date.now();
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const code = await fixture.code(address, sent-1000);
  try {
    await page.locator("#auth-code").evaluate((node, value) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(node,value); node.dispatchEvent(new Event("input",{bubbles:true})); },code);
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"));
  } catch { await page.locator("#auth-code").evaluateAll((nodes) => nodes.forEach((node) => { node.value=""; })); throw new Error("Real local OTP verification failed (value redacted)"); }
  return sent;
}
async function attach(context) { await context.addCookies(cookies); }
async function stored() { return (await fixture.admin.from("profiles").select("*").eq("id",userId).single()).data; }
async function scan(page) {
  const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
  expect(result.violations).toEqual([]);
}

test("anonymous account pages and mutations fail closed with private caching", async ({ page, request, context }) => {
  for (const route of routes) { const response = await page.goto(route); expect(response.headers()["cache-control"]).toContain("no-store"); await expect(page).toHaveURL(/\/sign-in\?next=/); }
  const profile = await request.patch("/api/account/profile", { headers, data: profileFields });
  expect(profile.status()).toBe(401); expect(profile.headers()["cache-control"]).toContain("no-store");
  expect((await request.post("/api/account/appearance", { headers, data: { theme_preference: "dark" } })).status()).toBe(401);
  expect((await request.get("/api/account/appearance")).status()).toBe(401);
  await context.addCookies([{name:"sb-127-auth-token",value:`base64-${Buffer.from(JSON.stringify({access_token:"invalid-token",refresh_token:"invalid-refresh",expires_at:1})).toString("base64url")}`,url:origin}]);
  await page.goto("/account/profile");await expect(page).toHaveURL(/\/sign-in/);
  await context.clearCookies();
});

test("real OTP opens My Events with a null-name greeting and navigable empty state", async ({ page, context }) => {
  await page.goto("/dashboard"); firstSent = await login(page, email);
  await expect(page.getByRole("heading", { name: "My Events", exact: true })).toBeVisible();
  await expect(page.getByText(/Welcome to your workspace/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Complete your profile" })).toBeVisible();
  cookies = await context.cookies(); userId = session(cookies).user.id;
  await page.getByRole("link", { name: "Create a gift exchange", exact: true }).click();
  await expect(page).toHaveURL("/create"); await expect(page.getByRole("heading", { name: "Create a gift exchange", exact: true })).toBeVisible();
  await page.goto("/dashboard"); await page.getByRole("link", { name: "Join an event", exact: true }).click(); await expect(page).toHaveURL("/join");
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Account navigation" });
  await expect(nav.getByRole("link", { name: "My Events" })).toHaveAttribute("aria-current","page");
  await nav.getByRole("link", { name: "My Profile" }).click(); await expect(page).toHaveURL("/account/profile");
  await expect(page.getByLabel("Authentication email", { exact:true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Authentication email", { exact:true })).toHaveValue(email);
  await expect(page.getByLabel("Timezone", { exact:true })).toHaveValue("UTC");
});

test("Unicode name, timezone and supported language persist through actual owner-only profile saves", async ({ page, context, browser }) => {
  await attach(context); await page.goto("/account/profile");
  await page.getByLabel("Full name", { exact:true }).fill(profileFields.full_name);
  await page.getByLabel("Timezone", { exact:true }).fill(profileFields.timezone);
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Your profile has been saved." })).toBeVisible();
  expect((await stored()).full_name).toBe(profileFields.full_name); expect((await stored()).timezone).toBe("Asia/Tokyo");
  await page.reload();
  await expect(page.getByLabel("Full name", { exact:true })).toHaveValue(profileFields.full_name);
  await expect(page.getByLabel("Timezone", { exact:true })).toHaveValue("Asia/Tokyo");
  await expect(page.getByLabel("Interface language")).toHaveValue("en");
  await page.goto("/dashboard"); await expect(page.getByText(/Welcome back, Fictional/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Complete your profile" })).toHaveCount(0);
  const withoutJS=await browser.newContext({baseURL:origin,javaScriptEnabled:false});
  try {
    await withoutJS.addCookies(cookies);const fallback=await withoutJS.newPage();
    await fallback.goto("/account/profile");await fallback.getByLabel("Full name",{exact:true}).fill("Unsaved fallback name");
    const request=fallback.waitForRequest(req=>new URL(req.url()).pathname==="/api/account/profile");
    await fallback.getByRole("button",{name:"Save profile"}).click();
    const submission=await request;
    expect(submission.method()).toBe("POST");expect(new URL(submission.url()).search).toBe("");
    expect((await stored()).full_name).toBe(profileFields.full_name);
  } finally { await withoutJS.close(); }
});

test("crafted fields, cross-origin requests and cross-account REST operations cannot bypass protections", async ({ context, browser }) => {
  await attach(context);
  const other = await browser.newContext({ baseURL:origin });
  try {
    const otherPage = await other.newPage(); const otherEmail = fixture.email();
    await otherPage.goto("/sign-in"); await login(otherPage,otherEmail);
    otherId = session(await other.cookies()).user.id;
    expect(!(await fixture.admin.from("profiles").update({ full_name:"Other fictional giver" }).eq("id",otherId)).error).toBe(true);
    for (const field of ["id","user_id","account_status","created_at","updated_at","avatar_path","email_verified_at","email_consent_at","whatsapp_verified_at","whatsapp_consent_at","email"]) {
      const result = await context.request.patch("/api/account/profile", { headers, data:{ ...profileFields,[field]:otherId } }); expect(result.status()).toBe(400);
    }
    const cross = await context.request.patch("/api/account/profile", { headers:{ origin:"https://untrusted.example" }, data:profileFields }); expect(cross.status()).toBe(400);
    expect((await context.request.post("/api/account/appearance", { headers, data:{ theme_preference:"dark", id:otherId } })).status()).toBe(400);
    const identity = session(cookies); const direct = fixture.publicClient();
    expect(!(await direct.auth.setSession({ access_token:identity.access_token, refresh_token:identity.refresh_token })).error).toBe(true);
    const denied = await direct.from("profiles").update({ full_name:"Forbidden" }).eq("id",otherId).select("id");
    expect(!denied.error && denied.data.length===0).toBe(true);
    expect((await direct.from("contact_preferences").update({ email_verified_at:new Date().toISOString() }).eq("user_id",userId)).error?.code).toBe("42501");
    const a = await context.request.get("/account/profile"); const b = await other.request.get("/account/profile");
    expect(a.headers()["cache-control"]).toContain("no-store"); expect(b.headers()["cache-control"]).toContain("no-store");
    expect((await a.text()).includes(otherEmail)).toBe(false); expect((await b.text()).includes(email)).toBe(false);
    expect((await stored()).full_name).toBe(profileFields.full_name);
  } finally { await other.close(); }
});

test("all account pages and both mutation endpoints enforce current status and missing-profile denial", async ({ page, context }) => {
  await attach(context);
  const identity=session(cookies), direct=fixture.publicClient();
  expect(!(await direct.auth.setSession({ access_token:identity.access_token,refresh_token:identity.refresh_token })).error).toBe(true);
  try {
    for(const status of ["suspended","deletion_pending"]) {
      expect(!(await fixture.admin.from("profiles").update({ account_status:status }).eq("id",userId)).error).toBe(true);
      for(const route of routes) { await page.goto(route); await expect(page).toHaveURL("/account/restricted"); }
      expect((await context.request.patch("/api/account/profile",{headers,data:profileFields})).status()).toBe(403);
      expect((await context.request.post("/api/account/appearance",{headers,data:{theme_preference:"dark"}})).status()).toBe(403);
      const denied=await direct.from("profiles").update({full_name:"Denied"}).eq("id",userId).select("id");expect(!denied.error&&denied.data.length===0).toBe(true);
    }
  } finally { await fixture.admin.from("profiles").update({account_status:"active"}).eq("id",userId); }
  const original=await stored(); const contacts=(await fixture.admin.from("contact_preferences").select("*").eq("user_id",userId).single()).data;
  try {
    expect(!(await fixture.admin.from("profiles").delete().eq("id",userId)).error).toBe(true);
    for(const route of routes){await page.goto(route);await expect(page.getByRole("heading",{name:"Account access unavailable"})).toBeVisible();}
    expect((await context.request.patch("/api/account/profile",{headers,data:profileFields})).status()).toBe(403);
  } finally {
    expect(!(await fixture.admin.from("profiles").insert(original)).error).toBe(true);
    expect(!(await fixture.admin.from("contact_preferences").insert(contacts)).error).toBe(true);
  }
});

test("account appearance is authoritative across selectors, refresh and device changes without automatic writes", async ({ page, context }) => {
  await attach(context);
  expect(!(await fixture.admin.from("profiles").update({theme_preference:"dark", avatar_path:"https://untrusted.example/avatar.svg"}).eq("id",userId)).error).toBe(true);
  await page.addInitScript(() => localStorage.setItem("anygift-appearance","light"));
  const external=[]; page.on("request",(request)=>{if(new URL(request.url()).hostname!=="127.0.0.1")external.push(true);});
  const response=await page.goto("/account/settings");
  expect((await response.text()).includes('data-account-appearance="dark"')).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  const select=page.getByLabel("Account appearance",{exact:true});
  await expect(select).toHaveValue("dark");
  const second=await context.newPage();
  try {
    await second.goto("/account/settings");
  await select.selectOption("light");
  await expect(select).toBeEnabled(); expect((await stored()).theme_preference).toBe("light");
    await expect(second.getByLabel("Account appearance",{exact:true})).toHaveValue("light");
  } finally { await second.close(); }
  expect(await page.evaluate(()=>localStorage.getItem("anygift-appearance"))).toBe("light");
  await page.reload(); await expect(select).toHaveValue("light");
  await select.selectOption("system");await expect(select).toBeEnabled();
  const stamp=(await stored()).updated_at;
  await page.emulateMedia({colorScheme:"dark"});await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  await page.emulateMedia({colorScheme:"light"});await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  expect((await stored()).theme_preference).toBe("system");expect((await stored()).updated_at).toBe(stamp);
  await page.goto("/join"); await page.getByLabel("Appearance",{exact:true}).selectOption("dark"); await expect(page.getByLabel("Appearance",{exact:true})).toBeEnabled();
  expect((await stored()).theme_preference).toBe("dark");
  await page.goto("/account/settings");await expect(select).toHaveValue("dark");
  expect(external).toEqual([]);
  await expect(page.getByText("(in_app)",{exact:true})).toBeVisible();
  const contacts=(await fixture.admin.from("contact_preferences").select("*").eq("user_id",userId).single()).data;
  for(const field of ["notification_email","email_verified_at","email_consent_at","whatsapp_number","whatsapp_consent_at"])expect(contacts[field]).toBeNull();
  // Trusted fictional fixture only; no contact workflow or external send.
  expect(!(await fixture.admin.from("contact_preferences").update({preferred_channel:"email",notification_email:"notification-only@example.test"}).eq("user_id",userId)).error).toBe(true);
  expect(!(await fixture.admin.from("contact_preferences").update({email_verified_at:new Date().toISOString()}).eq("user_id",userId)).error).toBe(true);
  await page.reload();await expect(page.getByText("(email)",{exact:true})).toBeVisible();
  const notification=page.locator(".notification-status").filter({has:page.getByRole("heading",{name:"Email notifications",exact:true})});
  await expect(notification.getByText("Configured",{exact:true})).toBeVisible();
  await expect(notification.getByText("Verified",{exact:true})).toBeVisible();
  await expect(notification.getByText("Not provided",{exact:true})).toBeVisible();
  await expect(notification.locator("input,select,button")).toHaveCount(0);
});

test("invalid profiles and failed profile/appearance saves report failure and preserve confirmed data", async ({ page,context }) => {
  await attach(context);await page.goto("/account/profile");
  await page.getByLabel("Timezone",{exact:true}).fill("Mars/Olympus");await page.getByRole("button",{name:"Save profile"}).click();
  await expect(page.getByRole("alert").filter({hasText:"Check the highlighted fields"})).toBeVisible();
  await expect(page.getByText("Choose a valid IANA timezone",{exact:false})).toBeVisible();
  await page.getByLabel("Timezone",{exact:true}).fill("Asia/Tokyo");
  await page.getByLabel("Full name",{exact:true}).fill("Unsaved fictional name");
  await page.route("**/api/account/profile",route=>route.fulfill({status:503,contentType:"application/json",body:'{"error":"Temporary failure"}'}));
  await page.getByRole("button",{name:"Save profile"}).click();await expect(page.getByRole("alert").filter({hasText:"haven’t been saved"})).toBeVisible();
  expect((await stored()).full_name).toBe(profileFields.full_name);
  await page.unroute("**/api/account/profile");
  await page.goto("/account/settings");
  await page.route("**/api/account/appearance",route=>route.request().method()==="POST"?route.fulfill({status:503,contentType:"application/json",body:'{"error":"Temporary failure"}'}):route.continue());
  await page.getByLabel("Account appearance",{exact:true}).selectOption("light");
  await expect(page.locator(".appearance-feedback").first()).toContainText("previous preference has been restored");
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
  expect((await stored()).theme_preference).toBe("dark");expect(await page.evaluate(()=>localStorage.getItem("anygift-appearance"))).toBe("dark");
});

test("responsive workspace navigation, keyboard focus, both themes and accessibility", async ({page,context},testInfo)=>{
  test.setTimeout(120_000);await attach(context);
  const browserErrors=[];
  page.on("pageerror",()=>browserErrors.push(true));
  page.on("console",message=>{if(message.type()==="error")browserErrors.push(true);});
  for(const theme of ["light","dark"]){
    await page.goto("/account/settings");const selector=page.getByLabel("Account appearance",{exact:true});await selector.selectOption(theme);await expect(selector).toBeEnabled();
    for(const route of routes){
      await page.goto(route);
      for(const width of [280,320,390,768,1024,1440]){
        await page.setViewportSize({width,height:900});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
        if(width===390||width===1440){
          await scan(page);
          await page.screenshot({path:testInfo.outputPath(`${route.split("/").at(-1)}-${theme}-${width}.png`),fullPage:true,mask:[page.locator("#auth-identity-email")],maskColor:"#59675f"});
        }
      }
      const nav=page.getByRole("navigation",{name:"Account navigation"});await expect(nav.getByRole("link")).toHaveCount(3);
      const heights=await nav.getByRole("link").evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height));expect(heights.every(height=>height>=44)).toBe(true);
    }
  }
  await page.goto("/account/profile");await page.keyboard.press("Tab");await expect(page.getByRole("link",{name:"Skip to content"})).toBeFocused();await page.keyboard.press("Enter");await expect(page.locator("#workspace-content")).toBeFocused();
  expect(browserErrors).toEqual([]);
});

test("a separate browser restores the account theme, name and timezone after genuine reauthentication",async({browser})=>{
  test.setTimeout(100_000);
  const wait=Math.max(0,firstSent+61_000-Date.now());if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
  const fresh=await browser.newContext({baseURL:origin,colorScheme:"light"});
  try{
    await fresh.addInitScript(()=>localStorage.setItem("anygift-appearance","light"));
    const page=await fresh.newPage();await page.goto("/account/profile");await login(page,email);
    await expect(page).toHaveURL("/account/profile");await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
    await expect(page.getByLabel("Full name",{exact:true})).toHaveValue(profileFields.full_name);await expect(page.getByLabel("Timezone",{exact:true})).toHaveValue("Asia/Tokyo");
    expect(session(await fresh.cookies()).user.id===userId).toBe(true);
    await page.getByRole("button",{name:"Sign out",exact:true}).click();await expect(page).toHaveURL("/");
    await page.goto("/account/settings");await expect(page).toHaveURL(/\/sign-in/);
  }finally{await fresh.close();}
});
