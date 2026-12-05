import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {contextIdentifier,contextSeconds,signInvitationContext,readInvitationContext,validateContextSecret} from "../../src/lib/invitation-context.ts";
import {participantName,registrationLabel} from "../../src/features/registration/model.ts";
import {returnPath} from "../../src/features/auth/validation.ts";
import {isWorkspacePath} from "../../src/features/account/validation.ts";
test("encrypted continuation is confidential, randomised, authenticated and time-bounded",()=>{
 const key=randomBytes(32).toString("base64url"),token=randomBytes(32).toString("base64url"),now=1000000;
 const one=signInvitationContext(token,key,now),two=signInvitationContext(token,key,now);assert.notEqual(contextIdentifier(one),contextIdentifier(two));assert.equal(readInvitationContext(one,key,now),token);
 assert.equal(readInvitationContext(one,key,now+contextSeconds*1000),null);assert.equal(readInvitationContext(one,randomBytes(32).toString("base64url"),now),null);
 for(const value of [undefined,"",`${one}x`,one.replace(/^./,one[0]==="a"?"b":"a"),"x".repeat(1000)])assert.equal(readInvitationContext(value,key,now),null);
 assert.ok(!one.includes(token));assert.equal(one.split(".")[0],"v1");
});
test("continuation keys require canonical 256-bit entropy and never public placeholders",()=>{
 assert.equal(validateContextSecret(randomBytes(32).toString("base64url")).length,43);
 for(const value of [undefined,"placeholder","a".repeat(43),"x".repeat(42)])assert.throws(()=>validateContextSecret(value));
});
test("participant names support international scripts without accepting controls or empty values",()=>{
 assert.equal(participantName("  \u674e Ada\u00e9ze  "),"\u674e Ada\u00e9ze");
 for(const value of [undefined,12," ","a\nname","x".repeat(201),"a\u0085b"])assert.equal(participantName(value),null);
});
test("outcome labels distinguish pending, rejected, withdrawn and accepted memberships",()=>{
 const result=(membership_status,approval_status)=>registrationLabel({membership:{membership_status,approval_status}});
 assert.equal(result("accepted","pending"),"Pending approval");assert.equal(result("accepted","rejected"),"Request rejected");assert.equal(result("withdrawn","approved"),"Withdrawn");assert.equal(result("accepted","not_required"),"Registered");
});
test("continuation redirect is one constant path; raw bearer routes and external redirects remain rejected",()=>{
 assert.equal(returnPath("/join/continue"),"/join/continue");for(const value of ["/join/token","/join/continue?next=https://evil.example.test","//join/continue","https://evil.example.test","/join/%63ontinue"])assert.equal(returnPath(value),"/dashboard");
 const id="77777777-7777-4777-8777-000000000001";for(const suffix of ["","/gifting","/chats","/profile"]){const path=`/events/${id}/participant${suffix}`;assert.equal(returnPath(path),path);assert.equal(isWorkspacePath(path),true);}assert.equal(returnPath(`/events/${id}/participant/profile/extra`),"/dashboard");
});
