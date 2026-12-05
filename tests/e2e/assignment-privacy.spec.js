import {test,expect} from "@playwright/test";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {prepareAssignmentEvent,cleanupAssignments} from "../support/assignment-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
test.use({trace:"off",video:"off",screenshot:"off"});
test.setTimeout(180000);

test("genuine OTP sessions see no unrevealed mappings in HTML, DOM, RSC prefetch or existing event APIs",async({browser})=>{
 const f=await membershipFixture(5),contexts=[];
 try{
  const x=await prepareAssignmentEvent(f),id=x.event.id;
  const assignmentIds=JSON.parse(sql(`select json_agg(id) from private.assignments where draw_id=${literal(x.drawId)};`));
  const secret=[x.drawId,...assignmentIds,"giver_member_id","recipient_member_id","active_draw_id","first_draw_id","algorithm_version","CONFIDENTIAL_GIFT_CANARY"];
  const inspect=text=>{for(const value of secret)expect(text.includes(value),"No confidential draw data in ordinary browser payload").toBe(false);};
  for(const user of [f.owner,f.users[1]]){
   const context=await browser.newContext();contexts.push(context);const page=await context.newPage();
   await page.goto("/sign-in");await page.getByLabel("Email address",{exact:true}).fill(user.email);const sent=Date.now();
   await page.getByRole("button",{name:"Continue with email",exact:true}).click();await expect(page.getByRole("heading",{name:"Check your email",exact:true})).toBeVisible();
   const code=await f.auth.code(user.email,sent-1000);
   try{
    await page.locator("#auth-code").evaluate((node,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(node,value);node.dispatchEvent(new Event("input",{bubbles:true}));},code);
    await page.getByRole("button",{name:"Verify and continue",exact:true}).click();await page.waitForURL("/dashboard");
   }catch{await page.locator("#auth-code").evaluateAll(nodes=>nodes.forEach(n=>{n.value="";}));throw new Error("Genuine privacy OTP session failed; credential redacted");}
   const pending=[],payloads=[];
   page.on("response",response=>{
    const url=new URL(response.url());
    if(url.origin==="http://127.0.0.1:3100"&&(/^\/events(?:\/|$)/.test(url.pathname)||url.pathname==="/dashboard"))pending.push(response.text().then(text=>payloads.push(text)).catch(()=>{}));
   });
   const paths=user===f.owner?["/dashboard",`/events/${id}`,`/events/${id}/people`,`/events/${id}/draw`]:["/dashboard",`/events/${id}/participant`,`/events/${id}/participant/profile`,`/events/${id}/participant/gifting`];
   for(const path of paths){const response=await page.goto(path);expect(response.status()).toBe(200);inspect(await page.content());await page.getByRole("link",{name:"My Events",exact:true}).first().hover();}
   // Read actual authenticated RSC prefetch responses as well as rendered HTML.
   // Existing private sidebars intentionally disable automatic Link prefetch.
   for(const path of paths.filter(value=>value!=="/dashboard")){
    const response=await context.request.get(path,{headers:{RSC:"1","Next-Router-Prefetch":"1",Purpose:"prefetch"}});
    expect(response.ok()).toBe(true);expect(response.headers()["content-type"]).toContain("text/x-component");inspect(await response.text());
   }
   await page.waitForLoadState("networkidle");await Promise.all(pending);expect(payloads.length).toBeGreaterThan(0);for(const text of payloads)inspect(text);
   for(const path of ["/api/v1/events",`/api/v1/events/${id}`,...(user===f.owner?[`/api/v1/events/${id}/members`,`/api/v1/events/${id}/draw/readiness`]:[])]){
    const response=await context.request.get(path);expect(response.ok()).toBe(true);expect(response.headers()["cache-control"]).toContain("no-store");inspect(await response.text());
   }
   expect((await context.request.post(`/api/v1/events/${id}/draw`,{headers:{origin:"http://127.0.0.1:3100"},data:{}})).status()).toBe(404);
  }
 }finally{await Promise.allSettled(contexts.map(context=>context.close()));await cleanupAssignments(f);}
});
