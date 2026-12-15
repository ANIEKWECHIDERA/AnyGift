import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";
import {messagingFixture,cleanupDraws} from "../support/messaging-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
test.use({trace:"off",video:"off",screenshot:"off",actionTimeout:15000});test.describe.configure({mode:"serial"});test.setTimeout(180000);
const origin="http://127.0.0.1:3100";let x,a,b,A,B,page,scopeA,scopeB,c,first,reply;const contexts=[];
const list=()=>"/api/v1/events/"+x.e.id+"/conversations";
const messages=()=>"/api/v1/conversations/"+c+"/messages";
const headers=s=>({origin,"X-AnyGift-Member":s.member_id,"X-AnyGift-Period":s.participation_epoch,"X-AnyGift-Draw":s.draw_context});
async function data(r){expect(r.ok(),"Actual authenticated operation succeeded").toBe(true);expect(r.headers()["cache-control"]).toContain("no-store");const body=await r.json();expect(body.success).toBe(true);return body.data;}
async function login(browser,user){
 const context=await browser.newContext();contexts.push(context);const p=await context.newPage();await p.goto("/sign-in");await p.getByLabel("Email address",{exact:true}).fill(user.email);const since=Date.now();
 await p.getByRole("button",{name:"Continue with email",exact:true}).click();await expect(p.getByRole("heading",{name:"Check your email",exact:true})).toBeVisible();
 const code=await x.f.auth.code(user.email,since-1000);
 try{await p.locator("#auth-code").evaluate((n,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(n,v);n.dispatchEvent(new Event("input",{bubbles:true}));},code);
  await p.getByRole("button",{name:"Verify and continue",exact:true}).click();await p.waitForURL("/dashboard");
 }catch{await p.locator("#auth-code").evaluateAll(ns=>ns.forEach(n=>n.value="")).catch(()=>{});throw new Error("Genuine messaging OTP login failed; code withheld");}
 return {context,page:p};
}
test.beforeAll(async()=>{x=await messagingFixture({participating:true,draw:false});a=x.participants[0];});
test.afterAll(async()=>{await Promise.allSettled(contexts.map(c=>c.close()));if(x)await cleanupDraws(x.f);});
test("messaging HTTP methods, origin, strict fields and pre-reveal delivery use genuine OTP sessions",async({browser,request})=>{
 expect((await request.get(list())).status()).toBe(401);
 expect((await request.post(list()+"/incoming/messages",{headers:{origin:"https://untrusted.example.test"},data:{}})).status()).toBe(403);
 expect((await request.post(list()+"/incoming/messages",{headers:{origin},data:{}})).status()).toBe(401);
 const aa=await login(browser,a);A=aa.context;page=aa.page;
 await data(await A.request.post("/api/v1/events/"+x.e.id+"/draw",{headers:{origin},data:{expected_event_version:(await x.f.view(x.e)).version,request_id:randomUUID(),confirmed:true}}));
 b=x.peer(a,"incoming");scopeA=await x.scope(a);scopeB=await x.scope(b);
 const bb=await login(browser,b);B=bb.context;
 expect((await A.request.get(list())).status()).toBe(400);
 const discovery=await data(await A.request.get(list(),{headers:headers(scopeA)}));expect(discovery.conversations).toHaveLength(2);
 expect((await A.request.post(list()+"/incoming/messages",{headers:headers(scopeA),data:{client_message_id:randomUUID(),content:"Fictional",sender_member_id:scopeB.member_id}})).status()).toBe(400);
 const malformed=Buffer.concat([Buffer.from('{"client_message_id":"'+randomUUID()+'","content":"'),Buffer.from([255]),Buffer.from('"}')]);
 expect((await A.request.post(list()+"/incoming/messages",{headers:{...headers(scopeA),"content-type":"application/json"},data:malformed})).status()).toBe(400);
 first=await data(await A.request.post(list()+"/incoming/messages",{headers:headers(scopeA),data:{client_message_id:randomUUID(),content:"PRIVATE_MESSAGING_HTTP_CANARY"}}));c=first.conversation_id;
 expect((await B.request.get(messages(),{headers:headers(scopeB)})).status()).toBe(409);
 const waiting=await data(await B.request.get(list(),{headers:headers(scopeB)}));const outgoing=waiting.conversations.find(v=>v.perspective==="outgoing");
 expect(outgoing).toMatchObject({state:"reveal_required",conversation_id:null,recipient_display_name:null,unread_count:null});
});
test("real reveal, history, send, read and report endpoints expose exact relative fields",async()=>{
 await data(await B.request.post("/api/v1/events/"+x.e.id+"/draw/reveal",{headers:headers(scopeB),data:{}}));
 let h=await data(await B.request.get(messages(),{headers:headers(scopeB)}));expect(h.messages[0].sender_label).toBe("My Recipient");
 expect(Object.keys(h.messages[0]).sort()).toEqual(["id","position","direction","sender_label","content","created_at","state"].sort());
 reply=await data(await B.request.post(messages(),{headers:headers(scopeB),data:{client_message_id:randomUUID(),content:"PRIVATE_REPLY_HTTP_CANARY"}}));
 h=await data(await A.request.get(messages()+"?after=0&limit=50",{headers:headers(scopeA)}));expect(h.messages[1].sender_label).toBe("My Secret Santa");
 for(const u of x.f.users){expect(JSON.stringify(h).includes(u.id)).toBe(false);expect(JSON.stringify(h).includes(u.email)).toBe(false);}
 const r=await data(await A.request.post("/api/v1/conversations/"+c+"/read",{headers:headers(scopeA),data:{position:"2"}}));expect(r).toMatchObject({last_read_position:"2",unread_count:0});
 const report=await data(await A.request.post("/api/v1/messages/"+reply.message.id+"/report",{headers:headers(scopeA),data:{reason:"spam_scam"}}));expect(Object.keys(report).sort()).toEqual(["report_id","submitted"]);
 expect((await A.request.get(messages()+"?limit=51",{headers:headers(scopeA)})).status()).toBe(400);
 expect((await A.request.get(messages()+"?before=1&after=0",{headers:headers(scopeA)})).status()).toBe(400);
 expect((await A.request.get(messages()+"?sender="+scopeB.member_id,{headers:headers(scopeA)})).status()).toBe(400);
 expect((await A.request.get("/api/v1/conversations/"+c+"/read",{headers:headers(scopeA)})).status()).toBe(405);
 // The largest allowed decoded value also works when JSON uses surrogate
 // escapes, rather than depending on one serializer's wire representation.
 const escaped=JSON.stringify({client_message_id:randomUUID(),content:"🎁".repeat(2000)}).replaceAll("🎁","\\ud83c\\udf81");
 const large=await data(await A.request.post(messages(),{headers:{...headers(scopeA),"content-type":"application/json"},data:escaped}));expect([...large.message.content]).toHaveLength(2000);
});
test("a real committed response lost in transit recovers with the same logical message ID",async()=>{
 const key=randomUUID(),body={client_message_id:key,content:"PRIVATE_LOST_RESPONSE_CANARY"};let committed;
 await page.route("**"+messages(),async route=>{const response=await route.fetch();expect(response.ok()).toBe(true);committed=(await response.json()).data;await route.abort("failed");});
 try{
  const received=await page.evaluate(async({url,headers,body})=>{try{await fetch(url,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body)});return true;}catch{return false;}},{url:messages(),headers:headers(scopeA),body});
  expect(received).toBe(false);expect(committed).toBeTruthy();
 }finally{await page.unroute("**"+messages());}
 const recovered=await data(await A.request.post(messages(),{headers:headers(scopeA),data:body}));expect(recovered).toEqual(committed);
 expect((await A.request.post(messages(),{headers:headers(scopeA),data:{...body,content:"Conflicting content"}})).status()).toBe(409);
 expect(sql("select count(*) from private.messages where conversation_id="+literal(c)+" and client_message_id="+literal(key)+";")).toBe("1");
});
test("ordinary HTML/RSC and the honest Chats placeholder contain no message bodies or resource identifiers",async({browser})=>{
 for(const route of ["/dashboard","/events/"+x.e.id,"/events/"+x.e.id+"/people","/events/"+x.e.id+"/draw","/events/"+x.e.id+"/participant","/events/"+x.e.id+"/participant/chats"]){
  for(const extra of [{},{RSC:"1","Next-Router-Prefetch":"1",Purpose:"prefetch"}]){
   const r=await A.request.get(route,{headers:extra});expect(r.ok()).toBe(true);const text=await r.text();
   for(const secret of ["PRIVATE_MESSAGING_HTTP_CANARY","PRIVATE_REPLY_HTTP_CANARY","PRIVATE_LOST_RESPONSE_CANARY",c,first.message.id,reply.message.id])expect(text.includes(secret)).toBe(false);
  }
 }
 const third=x.participants.find(u=>u!==a&&u!==b),other=await login(browser,third),saved=await A.cookies();
 try{await A.clearCookies();await A.addCookies(await other.context.cookies());
  expect((await A.request.post(list()+"/incoming/messages",{headers:headers(scopeA),data:{client_message_id:randomUUID(),content:"Stale account must not send"}})).status()).toBe(409);
  expect((await A.request.get(messages(),{headers:headers(scopeA)})).status()).toBe(404);
 }finally{await A.clearCookies();await A.addCookies(saved);}
 await page.goto("/events/"+x.e.id+"/participant/chats");await expect(page.getByRole("button",{name:/send message/i})).toHaveCount(0);
});
