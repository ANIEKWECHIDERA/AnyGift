import test from "node:test";
import assert from "node:assert/strict";
import {filterEvents,roleText,cancellationReason} from "../../src/features/events/management-model.ts";
import {returnPath} from "../../src/features/auth/validation.ts";
test("event filters preserve one dual-role event and separate organising/participating/drafts",()=>{
  const events=[{id:"dual",viewer_is_organiser:true,viewer_is_participant:true,status:"registration_open"},{id:"participant",viewer_is_organiser:false,viewer_is_participant:true,status:"cancelled"},{id:"draft",viewer_is_organiser:true,viewer_is_participant:false,status:"draft"}];
  assert.equal(filterEvents(events,"all").length,3);assert.deepEqual(filterEvents(events,"organising").map(e=>e.id),["dual","draft"]);assert.deepEqual(filterEvents(events,"participating").map(e=>e.id),["dual","participant"]);assert.deepEqual(filterEvents(events,"drafts").map(e=>e.id),["draft"]);assert.equal(roleText(events[0]),"Organiser & participant");
});
test("confidential cancellation text has an explicit bounded contract",()=>{
  assert.equal(cancellationReason("  Fictional reason\nSecond line  "),"Fictional reason\nSecond line");assert.equal(cancellationReason(" "),null);assert.equal(cancellationReason(null),null);
  for(const value of [123,{},"x".repeat(1001),"A\u0000B","A\u007fB"])assert.equal(cancellationReason(value),undefined);
});
test("event subpage return paths are exact and cannot become open redirects",()=>{
  const id="77777777-7777-4777-8777-000000000001";
  for(const section of ["people","draw","updates","settings"])assert.equal(returnPath(`/events/${id}/${section}`),`/events/${id}/${section}`);
  for(const path of [`/events/${id}/settings?next=https://untrusted.example.test`,`/events/${id}/../settings`,`//events/${id}/people`,`/events/${id}/members`,`/create/${id}/people`])assert.equal(returnPath(path),"/dashboard");
});
