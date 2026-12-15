import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
import {fixture,start,verify,disclose,audits} from "../support/disclosure-fixture.mjs";
import {cleanupDraws} from "../support/draw-fixture.mjs";
test("real five-minute administrative authorization and ten-minute OTP expiry",{timeout:720000},async t=>{
 const otp=await fixture(),grant=await fixture();
 try{
  const pending=await start(otp),authorized=await verify(grant,await start(grant));
  const bound=new Date(authorized.expires_at).getTime();assert.ok(bound<=Date.now()+300000&&bound>Date.now()+290000);
  // Real elapsed time; no clock/token timestamp changes or provider overrides.
  while(Date.now()<=bound+1000)await delay(Math.min(30000,bound+1001-Date.now()));
  await t.test("actual elapsed five-minute authorization rejects mapping release",async()=>{assert.equal((await disclose(grant,authorized)).error?.code,"P5402");assert.equal(audits(grant),0);});
  const expiry=new Date(pending.c.challenge_expires_at).getTime()+5000;
  while(Date.now()<=expiry)await delay(Math.min(30000,expiry+1-Date.now()));
  await t.test("actual elapsed ten-minute challenge and provider OTP both expire",async()=>{
   assert.equal((await otp.f.call(otp.owner,"assignment_disclosure_challenge",{p_event_id:otp.e.id,p_challenge_id:pending.c.challenge_id})).error?.code,"P5402");
   const actual=await otp.owner.client.auth.verifyOtp({email:otp.owner.email,token:pending.code,type:"email"});assert.ok(actual.error,"Actual provider rejects the expired code; value withheld");assert.equal(audits(otp),0);
  });
 }finally{await cleanupDraws(otp.f);await cleanupDraws(grant.f);}
});
