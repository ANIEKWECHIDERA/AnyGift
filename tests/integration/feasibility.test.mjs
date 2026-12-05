import test from "node:test";
import assert from "node:assert/strict";
import {membershipFixture} from "../support/membership-fixture.mjs";
import {matchingRead,restriction,exclusionEvent,cleanupExclusions} from "../support/exclusion-fixture.mjs";
import {registrationSql as sql,literal} from "../support/registration-concurrency.mjs";
import {executeFeasibility} from "../../src/features/matching/execution.ts";
test("genuine owner snapshots feed the real bounded worker without creating draw records",async t=>{
 const f=await membershipFixture(5);let x;
 const read=async e=>f.ok(await matchingRead(f,e));
 async function compute(e){const snapshot=await read(e),input={eventId:e.id,memberIds:snapshot.members.map(m=>m.member_id),exclusions:snapshot.applicable_exclusions.map(r=>({giverId:r.giver_member_id,recipientId:r.recipient_member_id}))};return {snapshot,result:await executeFeasibility(input)};}
 try{
 await t.test("incomplete gifting remains in a mathematically feasible complete roster",async()=>{x=await exclusionEvent(f);const {snapshot,result}=await compute(x.e);assert.equal(snapshot.preliminary_ready,false);assert.equal(snapshot.registered_count,3);assert.equal(result.outcome,"FEASIBLE");assert.deepEqual(Object.keys(result).sort(),["diagnostic","outcome"]);});
 await t.test("a directional exclusion remains feasible, mutual three-person exclusion is proven impossible",async()=>{let data=await read(x.e);const [g,r]=data.members.map(m=>m.member_id);f.ok(await restriction(f,x.e,g,r,{version:data.event_version}));assert.equal((await compute(x.e)).result.outcome,"FEASIBLE");data=await read(x.e);f.ok(await restriction(f,x.e,g,r,{version:data.event_version,mutual:true}));const checked=await compute(x.e);assert.equal(checked.result.outcome,"IMPOSSIBLE");assert.equal(checked.snapshot.applicable_exclusion_count,2);});
 await t.test("a saved snapshot may remain mathematically valid after a later event version, but is visibly distinct from fresh input",async()=>{const old=await read(x.e),[g,r]=old.members.map(m=>m.member_id);f.ok(await restriction(f,x.e,g,r,{version:old.event_version,mutual:true,action:"remove"}));const fresh=await read(x.e);assert.notEqual(fresh.input_context,old.input_context);assert.ok(fresh.event_version>old.event_version);assert.equal((await compute(x.e)).result.outcome,"FEASIBLE");});
 await t.test("trusted account moderation does not remove a participant or change mathematical feasibility",async()=>{const before=await read(x.e),a=f.users[1];sql(`update public.profiles set account_status='deletion_pending' where id=${literal(a.id)};`);try{const {snapshot,result}=await compute(x.e);assert.equal(snapshot.event_version,before.event_version);assert.equal(snapshot.input_context,before.input_context);assert.equal(snapshot.registered_count,3);assert.equal(snapshot.preliminary_ready,false);assert.equal(result.outcome,"FEASIBLE");}finally{sql(`update public.profiles set account_status='active' where id=${literal(a.id)};`);}});
 await t.test("repeated feasibility leaves event version, roster and confidential draw tables unchanged",async()=>{const before=await read(x.e);for(let i=0;i<3;i++)assert.equal((await compute(x.e)).result.outcome,"FEASIBLE");const after=await read(x.e);assert.equal(after.event_version,before.event_version);assert.equal(after.input_context,before.input_context);for(const table of ["draw_runs","draw_members","assignments"])assert.equal(sql(`select count(*) from private.${table} where event_id=${literal(x.e.id)};`),"0");});
 }finally{await cleanupExclusions(f);}
});
