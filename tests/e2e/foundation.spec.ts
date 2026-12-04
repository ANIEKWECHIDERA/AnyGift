import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const destinations = [
  { path: "/create", link: "Create a gift exchange", title: "Create a gift exchange" },
  { path: "/join", link: "Join an event", title: "Join an event" },
  { path: "/sign-in", link: "Sign in", title: "Sign in" },
  { path: "/privacy", link: "Privacy", title: "Privacy" },
  { path: "/terms", link: "Terms", title: "Terms" },
];
const routes = ["/", ...destinations.map(({ path }) => path), "/missing-page"];

async function expectNoOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
}

test("landing content, local assets and browser console", async ({ page }) => {
  const errors: string[] = [];
  const externalRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "127.0.0.1") externalRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page).toHaveTitle("AnyGift — Make giving effortless.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Make givingeffortless.");
  for (const title of ["Invite", "Draw", "Give"]) {
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  await page.getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/#how-it-works$/);
  await expect(page.getByRole("heading", { level: 2 })).toBeInViewport();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "' + getComputedStyle(document.body).fontFamily.split(",")[0].replaceAll('"', '') + '"'))).toBe(true);
  expect(errors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

for (const destination of destinations) {
  test(`navigation to ${destination.path} reaches its current destination`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: destination.link, exact: true }).click();
    if (["/create", "/sign-in"].includes(destination.path)) {
      await expect(page).toHaveURL(destination.path === "/create" ? /\/sign-in\?next=%2Fcreate$/ : "/sign-in");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
      await expect(page.getByLabel("Email address")).toBeVisible();
    } else {
      await expect(page).toHaveURL(destination.path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(destination.title);
      await expect(page.getByRole("heading", { name: "Not implemented yet" })).toBeVisible();
      await expect(page.locator("input, form")).toHaveCount(0);
    }
    await page.getByRole("link", { name: "Back to home" }).click();
    await expect(page).toHaveURL("/");
  });
}

test("unknown routes return a helpful 404", async ({ page }) => {
  const response = await page.goto("/missing-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL("/");
});

test("system appearance follows live changes and manual choices persist", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const root = page.locator("html");
  const select = page.getByLabel("Appearance");
  await expect(select).toHaveValue("system");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveAttribute("data-theme", "light");
  await select.selectOption("dark");
  await page.reload();
  await expect(select).toHaveValue("dark");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("link", { name: "Join an event", exact: true }).click();
  await expect(select).toHaveValue("dark");
  await select.selectOption("light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveAttribute("data-theme", "light");
  await select.selectOption("system");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(select).toHaveValue("system");
});

test("appearance syncs across tabs and handles cleared storage", async ({ page, context }) => {
  await page.goto("/");
  const second = await context.newPage();
  await second.goto("/");
  await page.getByLabel("Appearance").selectOption("dark");
  await expect(second.getByLabel("Appearance")).toHaveValue("dark");
  await second.evaluate(() => localStorage.clear());
  await expect(page.getByLabel("Appearance")).toHaveValue("system");
});

test("invalid saved preferences fall back to system", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("anygift-appearance", "invalid"));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByLabel("Appearance")).toHaveValue("system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("manual appearance works when local storage is blocked", async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ["getItem", "setItem"]) {
      Object.defineProperty(Storage.prototype, method, { value: () => { throw new Error("Storage blocked"); } });
    }
  });
  await page.goto("/");
  await page.getByLabel("Appearance").selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("keyboard navigation, skip link, focus and appearance selection", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  const create = page.getByRole("link", { name: "Create a gift exchange", exact: true });
  await expect(create).toBeFocused();
  expect(await create.evaluate((node) => getComputedStyle(node).outlineStyle)).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fcreate$/);
  await page.goto("/");
  for (let index = 0; index < 9; index++) await page.keyboard.press("Tab");
  await expect(page.getByLabel("Appearance")).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Appearance")).toHaveValue("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const width of [280, 320, 390, 768, 1024, 1440]) {
    test(`${colorScheme} layout at ${width}px has no horizontal overflow`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      for (const route of routes) {
        await page.goto(route);
        await expectNoOverflow(page);
        if (route === "/" && (width === 280 || width === 390 || width === 1440)) {
          await page.screenshot({ path: testInfo.outputPath("landing.png"), fullPage: true });
        }
        const controls = await page.locator('a:not(.skip-link), select').evaluateAll((nodes) =>
          nodes.map((node) => ({ label: node.textContent, height: node.getBoundingClientRect().height })),
        );
        for (const control of controls) expect(control.height, control.label ?? "control").toBeGreaterThanOrEqual(44);
      }
    });
  }
  for (const route of ["/", ...destinations.map(({ path }) => path)]) {
    test(`${colorScheme} accessibility scan of ${route}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(route);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test("200% text size reflows without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 800 });
  for (const route of routes) {
    await page.goto(route);
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await expectNoOverflow(page);
  }
});

test("reduced motion removes transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const duration = await page.getByRole("link", { name: "Create a gift exchange", exact: true }).evaluate((node) => getComputedStyle(node).transitionDuration);
  expect(duration).toBe("0s");
});

test("system dark theme and links work without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:3100/");
  expect(await page.locator("body").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(17, 24, 21)");
  await page.getByRole("link", { name: "Join an event", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Not implemented yet" })).toBeVisible();
  await context.close();
});
