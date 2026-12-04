import test from "node:test";
import assert from "node:assert/strict";
import { cents, decimal, formFrom, newForm, validateForm, wallInstant } from "../../src/features/events/model.ts";
test("money retains decimal precision at the PostgreSQL bound",()=>{
  assert.equal(cents("999999999999.99"),BigInt("99999999999999"));
  for(const value of ["1.001","1e2","NaN","-1","1000000000000","01",".5"])assert.equal(cents(value),null);
  assert.equal(decimal("0.1"),"0.10");
});
test("date-only and explicit midnight retain different intent",()=>{
  const base={...newForm("Africa/Lagos"),name:"Fictional exchange",exchange_date:"2027-12-20"};
  assert.equal(validateForm(base).config.exchange_at,null);
  const timed=validateForm({...base,exchange_time:"00:00"}).config;
  assert.equal(timed.exchange_at,"2027-12-19T23:00:00Z");
  assert.equal(formFrom(timed).exchange_time,"00:00");
  assert.equal(validateForm({...base,timezone:"europe/london"}).config.timezone,"Europe/London");
  assert.ok(validateForm({...base,exchange_date:"2027-02-30"}).errors.exchange_date);
});
test("DST gaps are rejected and repeated times require an explicit occurrence",()=>{
  assert.throws(()=>wallInstant("2027-03-14","02:30","America/New_York",""),/does not exist/);
  assert.throws(()=>wallInstant("2027-11-07","01:30","America/New_York",""),/twice/);
  assert.equal(wallInstant("2027-11-07","01:30","America/New_York","earlier"),"2027-11-07T05:30:00Z");
  assert.equal(wallInstant("2027-11-07","01:30","America/New_York","later"),"2027-11-07T06:30:00Z");
});
test("all four budgets, four currencies, optional details and international text validate",()=>{
  for(const budget_type of ["none","fixed","range","maximum"])for(const currency of ["NGN","USD","GBP","EUR"]){
    const result=validateForm({...newForm(),name:"Fictional \u674e exchange",description:"\u041f\u043e\u0434\u0430\u0440\u043a\u0438",budget_type,currency,budget_min:"0",budget_max:"12.99"});
    assert.ok(result.config);assert.deepEqual(result.errors,{});
  }
  assert.ok(validateForm({...newForm(),name:"Hi"}).errors.name);
  assert.ok(validateForm({...newForm(),name:"A valid event",budget_type:"range",budget_min:"5",budget_max:"4"}).errors.budget_min);
  assert.ok(validateForm({...newForm(),name:"A valid event",participant_limit:"51"}).errors.participant_limit);
});
