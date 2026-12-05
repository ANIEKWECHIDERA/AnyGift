import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {validateAppBaseUrl} from "../../src/lib/app-env.ts";
import {normalizePhone,normalizeInviteEmail,checkedInvitation,whatsappUrl,mailtoUrl,invitationMessage} from "../../src/features/invitations/model.ts";
import {createPreviewGuard,tokenHash} from "../../src/features/invitations/preview-guard.ts";
import {returnPath} from "../../src/features/auth/validation.ts";
test("trusted application origin permits local development without trusting arbitrary HTTP hosts",()=>{
  for(const origin of ["http://127.0.0.1:3000","http://localhost:3000","http://[::1]:3000","https://fictional.example.test"])assert.equal(validateAppBaseUrl(origin),origin);
  for(const value of [undefined,"invalid","http://external.example.test","https://u:p@example.test","https://example.test/path","https://example.test?a=b","https://example.test#fragment"])assert.throws(()=>validateAppBaseUrl(value));
});
test("phone parser uses full metadata and preserves international intent; fictional NANPA contacts only",()=>{
  assert.equal(normalizePhone("202 555 0123","US"),"+12025550123");assert.equal(normalizePhone("+1 (202) 555-0123","NG"),"+12025550123");
  for(const value of ["not a number","+0000000","call +12025550123","+12025550123 ext 1"])assert.equal(normalizePhone(value,"NG"),null);
});
test("email canonicalisation matches OTP without merging aliases",()=>{
  assert.equal(normalizeInviteEmail("  First.Last+gift@EXAMPLE.TEST  "),"first.last+gift@example.test");
  for(const value of [undefined,12,"a@b","a b@example.test","a\n@example.test"])assert.equal(normalizeInviteEmail(value),null);
});
test("strict invitation configuration rejects protected fields and contradictory contacts",()=>{
  const general={invitation_type:"general",invitee_name:null,invitee_phone:null,invitee_email:null,delivery_channel:"copy",expiry_days:30};
  assert.ok(checkedInvitation(general));
  for(const patch of [{created_by:"forged"},{expiry_days:0},{expiry_days:91},{expiry_days:"7"},{invitee_name:"Target"},{invitee_phone:"+12025550123"},{token_hash:"forged"}])assert.equal(checkedInvitation({...general,...patch}),null);
  const individual={...general,invitation_type:"individual",invitee_email:"Fictional+gift@Example.Test",expiry_days:7};assert.equal(checkedInvitation(individual).invitee_email,"fictional+gift@example.test");
  for(const patch of [{invitee_email:null},{invitee_phone:"+12025550123"},{delivery_channel:"manual_whatsapp"},{invitee_name:"x".repeat(201)}])assert.equal(checkedInvitation({...individual,...patch}),null);
});
test("manual share builders encode messages, contacts and subject without sending",()=>{
  const message=invitationMessage("Fictional & thoughtful", "http://127.0.0.1:3000/join/synthetic-demo-only","A fictional invitee");
  const targeted=new URL(whatsappUrl(message,"+12025550123"));assert.equal(targeted.origin,"https://wa.me");assert.equal(targeted.pathname,"/12025550123");assert.equal(targeted.searchParams.get("text"),message);
  assert.equal(new URL(whatsappUrl(message,null)).pathname,"/");const mail=new URL(mailtoUrl(message,"fictional+gift@example.test"));assert.equal(decodeURIComponent(mail.pathname),"fictional+gift@example.test");assert.equal(mail.searchParams.get("body"),message);assert.ok(mail.searchParams.get("subject"));
});
test("token format requires canonical 32-byte URL-safe entropy and hashes only",()=>{
  const token=randomBytes(32).toString("base64url");assert.equal(tokenHash(token)?.length,64);
  for(const value of ["", "x".repeat(42),"x".repeat(44),"/".repeat(43),"a".repeat(43),`${token}=`])assert.equal(tokenHash(value),null);
});
test("preview throttle bounds memory, per-token attempts, total attempts and recovery",()=>{
  const guard=createPreviewGuard();for(let n=0;n<30;n++)assert.equal(guard("synthetic-hash",100000),true);assert.equal(guard("synthetic-hash",100001),false);
  for(let n=31;n<120;n++)assert.equal(guard(`synthetic-${n}`,100001),true);assert.equal(guard(null,100001),false);assert.equal(guard("synthetic-hash",160001),true);
});
test("nested People return paths are exact and remain closed to redirect injection",()=>{
  const id="77777777-7777-4777-8777-000000000001";
  for(const section of ["invitations","requests"])assert.equal(returnPath(`/events/${id}/people/${section}`),`/events/${id}/people/${section}`);
  for(const tail of ["invitations?next=https://evil.example.test","invitations/extra","%69nvitations","../settings"])assert.equal(returnPath(`/events/${id}/people/${tail}`),"/dashboard");
});
