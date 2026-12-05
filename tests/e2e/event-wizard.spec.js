import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { localAuth } from "../support/local-auth.mjs";
test.use({trace:"off",screenshot:"off",video:"off"});
test.describe.configure({mode:"serial"});
const origin="http://127.0.0.1:3100",headers={origin};
let fixture,cookies,ownerId,publishedId,draftId;
function sql(input){const result=spawnSync("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{input,encoding:"utf8",windowsHide:true});if(result.status!==0)throw new Error("Scoped browser fixture SQL failed (details withheld)");return result.stdout.trim();}
const literal=id=>{if(!/^[a-f0-9-]{36}$/.test(id))throw new Error("Invalid fixture UUID");return `'${id}'`;};
test.beforeAll(()=>{fixture=localAuth();mkdirSync("test-results/task-3-2-regression",{recursive:true});});
test.afterAll(async()=>{if(ownerId)sql(`delete from public.events where organiser_id=${literal(ownerId)};`);if(fixture)await fixture.cleanup();});
test.afterEach(async({page})=>{await page.locator("#auth-code").evaluateAll(nodes=>nodes.forEach(node=>{node.value="";})).catch(()=>{});});
async function attach(context){await context.addCookies(cookies);}
async function screenshots(page,name){
  for(const theme of ["light","dark"]){
    const selector=page.getByLabel("Appearance",{exact:true});await selector.selectOption(theme);await expect(selector).toBeEnabled();await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
    for(const width of [280,320,390,768,1024,1440]){
      await page.setViewportSize({width,height:900});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),`${name} ${theme} ${width} has no overflow`).toBe(true);
      if(width===390||width===1440){
        const result=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();expect(result.violations).toEqual([]);
        await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();window.scrollTo(0,0);});
        await page.screenshot({path:`test-results/task-3-2-regression/${name}-${theme}-${width}.png`,fullPage:true});
      }
    }
  }
}
async function createViaApi(request,name="Fictional API draft"){
  const created=await request.post("/api/v1/events",{headers,data:{creation_key:randomUUID()}});expect(created.status()).toBe(201);
  const initial=(await created.json()).data;
  const saved=await request.patch(`/api/v1/events/${initial.event_id}`,{headers,data:{expected_version:initial.version,config:{name,timezone:"europe/london",exchange_type:"physical"}}});expect(saved.status()).toBe(200);
  const event=(await saved.json()).data;expect(event.timezone).toBe("Europe/London");return event;
}
test("event pages and APIs independently reject anonymous and cross-origin access",async({page,request})=>{
  for(const path of ["/create","/create/77777777-7777-4777-8777-000000000001","/events/77777777-7777-4777-8777-000000000001"]){await page.goto(path);await expect(page).toHaveURL(/\/sign-in\?next=/);}
  for(const path of ["/api/v1/events","/api/v1/events/77777777-7777-4777-8777-000000000001"]){const response=await request.get(path);expect(response.status()).toBe(401);expect(response.headers()["cache-control"]).toContain("no-store");expect((await response.json()).success).toBe(false);}
  expect((await request.post("/api/v1/events",{headers:{origin:"https://untrusted.example.test"},data:{creation_key:randomUUID()}})).status()).toBe(403);
  await page.goto("/join");await expect(page).toHaveURL("/join");
});
test("real OTP, five accessible steps, preserved values, review editing, draft resume and publication",async({page,context})=>{
  test.setTimeout(240_000);
  const email=fixture.email();await page.goto("/create");await page.getByLabel("Email address").fill(email);const sent=Date.now();await page.getByRole("button",{name:"Continue with email"}).click();await expect(page.getByRole("heading",{name:"Check your email"})).toBeVisible();
  const code=await fixture.code(email,sent-1000);
  try {await page.locator("#auth-code").evaluate((node,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(node,value);node.dispatchEvent(new Event("input",{bubbles:true}));},code);await page.getByRole("button",{name:"Verify and continue"}).click();await page.waitForURL("/create");}catch{await page.locator("#auth-code").evaluateAll(nodes=>nodes.forEach(node=>{node.value="";}));throw new Error("Genuine local OTP login failed (value redacted)");}
  cookies=await context.cookies();const users=await fixture.admin.auth.admin.listUsers();ownerId=users.data.users.find(user=>user.email===email).id;
  await expect(page.getByRole("navigation",{name:"Event creation progress"}).getByRole("button")).toHaveCount(5);
  await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(page.locator(".save-feedback[role=alert]")).toContainText("highlighted");await expect(page.getByLabel("Event name",{exact:true})).toHaveAttribute("aria-invalid","true");
  await page.getByLabel("Event name",{exact:true}).fill("Fictional \u674e winter exchange");await page.getByLabel("Description (optional)",{exact:true}).fill("A thoughtful exchange for fictional friends.");
  await page.getByLabel("Christmas",{exact:true}).check();await page.getByLabel("Exchange date (optional)",{exact:true}).fill("2027-12-20");await page.getByLabel("Event timezone",{exact:true}).fill("Africa/Lagos");await page.getByLabel("Exchange type",{exact:true}).selectOption("virtual");await page.getByLabel("Location or exchange arrangements (optional)",{exact:true}).fill("Share arrangements with the group later.");
  await screenshots(page,"step-1-details");await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(page.getByRole("heading",{name:"Gift budget",exact:true})).toBeFocused();
  draftId=new URL(page.url()).pathname.split("/").at(-1);
  await page.getByLabel("Budget type",{exact:true}).selectOption("range");await page.getByLabel("Minimum amount",{exact:true}).fill("0");await page.getByLabel("Maximum amount",{exact:true}).fill("125.99");await page.getByLabel("Currency",{exact:true}).selectOption("NGN");
  await screenshots(page,"step-2-budget");await page.getByRole("button",{name:"Back",exact:true}).click();await expect(page.getByLabel("Event name",{exact:true})).toHaveValue("Fictional \u674e winter exchange");await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(page.getByLabel("Maximum amount",{exact:true})).toHaveValue("125.99");await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByLabel("Will you participate in the exchange?",{exact:true}).selectOption("true");await page.getByLabel("Maximum participants",{exact:true}).fill("3");await page.getByLabel("Registration method",{exact:true}).selectOption("approval_required");await page.getByLabel("Registration deadline (optional)",{exact:true}).fill("2027-12-01T18:00:00");
  await screenshots(page,"step-3-participation");await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByLabel("Anonymous conversations",{exact:true}).selectOption("false");await page.getByLabel("Optional final identity reveal",{exact:true}).selectOption("true");await page.getByLabel("Additional event instructions (optional)",{exact:true}).fill("Wrap thoughtfully. Keep it simple.");
  await screenshots(page,"step-4-preferences");await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(page.getByRole("heading",{name:"Review and publish",exact:true})).toBeFocused();
  await expect(page.locator(".event-review")).toContainText("NGN 0.00 – NGN 125.99 per gift");await expect(page.locator(".event-review")).toContainText("Time not set");await expect(page.locator(".event-review")).toContainText("Approval required");await expect(page.locator(".event-review")).toContainText("Wrap thoughtfully");
  await screenshots(page,"step-5-review");await page.getByRole("button",{name:"Edit gift budget",exact:true}).click();await expect(page.getByRole("heading",{name:"Gift budget",exact:true})).toBeFocused();
  await page.getByLabel("Maximum amount",{exact:true}).fill("-1");await page.getByRole("button",{name:"Step 5: Review and publish",exact:true}).click();await expect(page.getByRole("heading",{name:"Gift budget",exact:true})).toBeVisible();await expect(page.locator("#budget_max-error")).toContainText("positive amount");
  await page.getByLabel("Maximum amount",{exact:true}).fill("125.99");await page.getByRole("button",{name:"Step 5: Review and publish",exact:true}).click();
  await page.getByRole("button",{name:"Save draft and exit",exact:true}).click();await expect(page).toHaveURL("/dashboard");await expect(page.getByRole("article")).toContainText("Fictional \u674e winter exchange");await page.getByRole("link",{name:"Resume draft",exact:true}).click();await expect(page).toHaveURL(`/create/${draftId}`);await page.reload();await expect(page.getByLabel("Event name",{exact:true})).toHaveValue("Fictional \u674e winter exchange");
  await expect(page.locator(".wizard-save-state")).toContainText("Saved draft");await screenshots(page,"saved-draft");await page.getByRole("button",{name:"Step 5: Review and publish",exact:true}).click();
  await page.getByRole("button",{name:"Publish event",exact:true}).click();await expect(page).toHaveURL(/\/events\/.+\?published=1/);publishedId=draftId;
  await expect(page.getByRole("heading",{name:"Your event is published",exact:true})).toBeVisible();await screenshots(page,"publication-confirmation");
  await page.getByRole("link",{name:"My Events",exact:true}).last().click();await expect(page).toHaveURL("/dashboard");await screenshots(page,"my-events");
});
test("budgets clear obsolete values and currency changes preserve numeric amounts",async({page,context})=>{
  await attach(context);await page.goto("/create");await page.getByLabel("Event name",{exact:true}).fill("Fictional budget modes");await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByLabel("Budget type",{exact:true}).selectOption("range");await page.getByLabel("Minimum amount",{exact:true}).fill("20");await page.getByLabel("Maximum amount",{exact:true}).fill("10");await page.getByRole("button",{name:"Continue",exact:true}).click();await expect(page.locator("#budget_min-error")).toContainText("cannot exceed");
  await page.getByLabel("Budget type",{exact:true}).selectOption("fixed");await expect(page.getByLabel("Minimum amount",{exact:true})).toHaveCount(0);await page.getByLabel("Gift amount",{exact:true}).fill("12.34");await page.getByLabel("Currency",{exact:true}).selectOption("EUR");await expect(page.getByLabel("Gift amount",{exact:true})).toHaveValue("12.34");await expect(page.getByText("Amounts are never automatically converted.",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.getByRole("status").filter({hasText:"All changes saved."})).toBeVisible();
  const id=new URL(page.url()).pathname.split("/").at(-1);let stored=(await (await context.request.get(`/api/v1/events/${id}`)).json()).data;expect(stored.budget_min).toBe(null);expect(stored.budget_max).toBe("12.34");expect(stored.currency).toBe("EUR");
  await page.getByLabel("Budget type",{exact:true}).selectOption("maximum");await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.getByRole("status").filter({hasText:"All changes saved."})).toBeVisible();
  await page.getByLabel("Budget type",{exact:true}).selectOption("none");await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.getByRole("status").filter({hasText:"All changes saved."})).toBeVisible();stored=(await (await context.request.get(`/api/v1/events/${id}`)).json()).data;expect(stored.budget_min).toBe(null);expect(stored.budget_max).toBe(null);expect(stored.currency).toBe(null);
  await page.getByRole("button",{name:"Step 1: Event details",exact:true}).click();await page.getByLabel("Event timezone",{exact:true}).fill("America/New_York");await page.getByLabel("Exchange date (optional)",{exact:true}).fill("2027-03-14");await page.getByLabel("Exchange time (optional)",{exact:true}).fill("02:30:00");
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.locator("#exchange_time-error")).toContainText("does not exist");
  await page.getByLabel("Exchange date (optional)",{exact:true}).fill("2027-11-07");await page.getByLabel("Exchange time (optional)",{exact:true}).fill("01:30:00");await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.locator("#exchange_time-error")).toContainText("twice");await page.getByLabel("Repeated exchange time",{exact:true}).selectOption("later");
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.getByRole("status").filter({hasText:"All changes saved."})).toBeVisible();await expect(page.getByLabel("Exchange time (optional)",{exact:true})).toHaveAttribute("aria-invalid","false");stored=(await (await context.request.get(`/api/v1/events/${id}`)).json()).data;expect(new Date(stored.exchange_at).toISOString()).toBe("2027-11-07T06:30:00.000Z");
  await page.reload();await expect(page.getByLabel("Exchange time (optional)",{exact:true})).toHaveValue("01:30:00");await page.getByLabel("Exchange date (optional)",{exact:true}).fill("2028-11-05");await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.locator("#exchange_time-error")).toContainText("twice");
});
test("failed saves, lost creation response and stale tabs recover without false success or duplicates",async({page,context})=>{
  await attach(context);await page.goto("/create");await page.getByLabel("Event name",{exact:true}).fill("Fictional retry draft");let lost=true;
  await page.route("**/api/v1/events",async route=>{if(route.request().method()==="POST"&&lost){lost=false;await route.fetch();await route.abort("failed");}else await route.continue();});
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.locator(".save-feedback[role=alert]")).toContainText("could not confirm");await expect(page.locator(".wizard-save-state")).toContainText("Unsaved");
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.getByRole("status").filter({hasText:"All changes saved."})).toBeVisible();
  const id=new URL(page.url()).pathname.split("/").at(-1);expect(sql(`select count(*) from public.events where organiser_id=${literal(ownerId)} and name='Fictional retry draft';`)).toBe("1");
  await page.unroute("**/api/v1/events");await page.getByLabel("Event name",{exact:true}).fill("Unsaved failed change");await page.route(`**/api/v1/events/${id}`,route=>route.request().method()==="PATCH"?route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({success:false,error:{message:"Temporary save failure."}})}):route.continue());
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.locator(".save-feedback[role=alert]")).toContainText("Temporary save failure");await expect(page.getByLabel("Event name",{exact:true})).toHaveValue("Unsaved failed change");await page.unroute(`**/api/v1/events/${id}`);
  const current=(await (await context.request.get(`/api/v1/events/${id}`)).json()).data;expect(current.name).toBe("Fictional retry draft");
  expect((await context.request.patch(`/api/v1/events/${id}`,{headers,data:{expected_version:current.version,config:{name:"Newer tab saved value"}}})).status()).toBe(200);
  await page.getByRole("button",{name:"Save draft",exact:true}).click();await expect(page.getByRole("button",{name:"Reload saved event",exact:true})).toBeVisible();await expect(page.getByLabel("Event name",{exact:true})).toHaveValue("Unsaved failed change");await page.getByRole("button",{name:"Reload saved event",exact:true}).click();await expect(page.getByLabel("Event name",{exact:true})).toHaveValue("Newer tab saved value");
});
test("API rejects crafted fields, cross-account reads and restricted users with private responses",async({context,page})=>{
  await attach(context);const event=await createViaApi(context.request);draftId=event.id;
  for(const config of [{organiser_id:randomUUID()},{status:"registration_open"},{version:99},{published_at:null},{is_participant:true},{participant_limit:51},{budget_type:"fixed",budget_max:"1.001",currency:"USD"}])expect((await context.request.patch(`/api/v1/events/${draftId}`,{headers,data:{expected_version:event.version,config}})).status()).toBe(400);
  expect((await context.request.get(`/api/v1/events/${randomUUID()}`)).status()).toBe(404);
  const other=await fixture.admin.auth.admin.createUser({email:fixture.email(),email_confirm:true});expect(other.error).toBe(null);
  const otherEvent=sql(`begin; set local role authenticated; select set_config('request.jwt.claims','{"sub":"${other.data.user.id}","role":"authenticated"}',true); select event_id from public.create_draft_event('${randomUUID()}'); commit;`).split(/\r?\n/).find(line=>/^[a-f0-9-]{36}$/.test(line));
  try {for(const path of [`/api/v1/events/${otherEvent}`]){expect((await context.request.get(path)).status()).toBe(404);expect((await context.request.patch(path,{headers,data:{expected_version:1,config:{name:"Other owner"}}})).status()).toBe(404);expect((await context.request.post(`${path}/publish`,{headers,data:{expected_version:1}})).status()).toBe(404);}}finally{sql(`delete from public.events where organiser_id=${literal(other.data.user.id)};`);}
  for(const status of ["suspended","deletion_pending"]){
    sql(`update public.profiles set account_status='${status}' where id=${literal(ownerId)};`);
    try {expect((await context.request.get("/api/v1/events")).status()).toBe(403);expect((await context.request.patch(`/api/v1/events/${draftId}`,{headers,data:{expected_version:event.version,config:{name:"Forbidden"}}})).status()).toBe(403);expect((await context.request.post(`/api/v1/events/${draftId}/publish`,{headers,data:{expected_version:event.version}})).status()).toBe(403);await page.goto(`/create/${draftId}`);await expect(page).toHaveURL("/account/restricted");}finally{sql(`update public.profiles set account_status='active' where id=${literal(ownerId)};`);}
  }
});
test("lost publication responses retry safely, drafts remain separate and keyboard navigation works",async({page,context})=>{
  await attach(context);const event=await createViaApi(context.request,"Fictional publication retry");await page.goto(`/create/${event.id}`);await page.keyboard.press("Tab");await expect(page.getByRole("link",{name:"Skip to content"})).toBeFocused();await page.keyboard.press("Enter");await expect(page.locator("#workspace-content")).toBeFocused();await page.getByRole("button",{name:"Step 5: Review and publish",exact:true}).click();let lost=true;
  await page.route(`**/api/v1/events/${event.id}/publish`,async route=>{if(lost){lost=false;await route.fetch();await route.abort("failed");}else await route.continue();});
  await page.getByRole("button",{name:"Publish event",exact:true}).click();await expect(page.locator(".save-feedback[role=alert]")).toContainText("could not confirm");expect(new URL(page.url()).pathname).toBe(`/create/${event.id}`);
  await page.getByRole("button",{name:"Publish event",exact:true}).click();await expect(page).toHaveURL(new RegExp(`/events/${event.id}`));await expect(page.getByRole("heading",{name:"Your event is published"})).toBeVisible();
  const published=(await (await context.request.get(`/api/v1/events/${event.id}`)).json()).data;expect(published.status).toBe("registration_open");expect(published.version).toBe(event.version+1);
  await page.goto(`/create/${publishedId}`);await expect(page).toHaveURL(`/events/${publishedId}`);
});
