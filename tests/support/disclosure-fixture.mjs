import assert from "node:assert/strict";
import {membershipFixture} from "./membership-fixture.mjs";
import {drawEvent,drawEnvelope,commitDraw,cleanupDraws} from "./draw-fixture.mjs";
import {attestDisclosure} from "../../src/features/draw/disclosure-provenance.ts";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";
export const jwtSession=session=>JSON.parse(Buffer.from(session.access_token.split(".")[1],"base64url").toString()).session_id;
export async function fixture(){const f=await membershipFixture(5);try{const {e}=await drawEvent(f);f.ok(await commitDraw(f,await drawEnvelope(f,e)));return {f,e,owner:f.owner};}catch(error){await cleanupDraws(f);throw error;}}
export async function start({f,e,owner}){
 const origin=(await owner.client.auth.getSession()).data.session;
 const c=f.ok(await f.call(owner,"request_assignment_disclosure",{p_event_id:e.id,p_confirmed:true}));
 const since=Date.now();const sent=await owner.client.auth.signInWithOtp({email:owner.email,options:{shouldCreateUser:false}});assert.ok(!sent.error,"Actual existing-email OTP request succeeded");
 f.ok(await f.call(owner,"arm_assignment_disclosure",attestDisclosure(owner.id,e.id,c.challenge_id)));
 const code=await f.auth.code(owner.email,since-1000);return {c,code,origin};
}
export async function verify(x,s){const {f,e,owner}=x;const result=await owner.client.auth.verifyOtp({email:owner.email,token:s.code,type:"email"});assert.ok(!result.error&&result.data.user.id===owner.id&&result.data.session,"Genuine provider OTP verification succeeded for the same actor");
 const session=jwtSession(result.data.session);const envelope=attestDisclosure(owner.id,e.id,s.c.challenge_id,{session,email:owner.email,code:s.code});const authorization=f.ok(await f.call(owner,"authorize_assignment_disclosure",envelope));return {...authorization,envelope,session};}
export const disclose=(x,a,user=x.owner)=>x.f.call(user,"disclose_event_assignments",{p_event_id:x.e.id,p_authorization_id:a.authorization_id,p_confirmed:true});
export const audits=x=>Number(sql(`select count(*) from private.assignment_disclosure_audit where event_id=${literal(x.e.id)};`));
