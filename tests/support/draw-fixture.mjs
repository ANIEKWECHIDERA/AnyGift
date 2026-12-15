import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";
import {exclusionEvent,completeGifting,cleanupExclusions} from "./exclusion-fixture.mjs";
import {executeDrawCandidate} from "../../src/features/matching/candidate-execution.ts";
import {attestDraw} from "../../src/features/draw/provenance.ts";
export {cleanupExclusions as cleanupDraws};
export async function drawEvent(f,options={}){
 const x=await exclusionEvent(f,options);
 if(options.participating){const r=f.ok(await f.call(f.owner,"participant_workspace",{p_event_id:x.e.id}))[0];f.ok(await f.call(f.owner,"save_my_event_name",{p_event_id:x.e.id,p_expected_version:r.membership.version,p_expected_event_version:r.event_version,p_display_name:"Fictional organiser"}));}
 for(const user of [...(options.participating?[f.owner]:[]),...(options.participants??f.users.slice(1,4))])await completeGifting(f,user,x.e);
 return x;
}
export async function drawEnvelope(f,e,{requestId=randomUUID(),version,user=f.owner}={}){
 const expected=version??(await f.view(e)).version;
 const prepared=f.ok(await f.call(user,"prepare_initial_draw",{p_event_id:e.id,p_request_id:requestId,p_expected_version:expected,p_confirmed:true}));
 if(prepared.receipt)return {receipt:prepared.receipt,requestId,expected};
 const s=prepared.snapshot,input={eventId:e.id,memberIds:s.members.map(m=>m.member_id),exclusions:s.applicable_exclusions.map(x=>({giverId:x.giver_member_id,recipientId:x.recipient_member_id}))};
 const result=await executeDrawCandidate(input);assert.equal(result.outcome,"FEASIBLE","Real production worker generated a complete candidate");
 return {envelope:attestDraw(user.id,requestId,s,result.candidate),snapshot:s,requestId,expected};
}
export const commitDraw=(f,args,user=f.owner)=>f.call(user,"commit_initial_draw",args.envelope);
export function drawFacts(e){return JSON.parse(sql(`select json_build_object('status',e.status,'version',e.version,'first',e.first_draw_id is not null,'active',e.active_draw_id is not null,
 'runs',(select count(*) from private.draw_runs where event_id=e.id),'roster',(select count(*) from private.draw_members where event_id=e.id),
 'assignments',(select count(*) from private.assignments where event_id=e.id),'receipts',(select count(*) from private.draw_requests where event_id=e.id)) from public.events e where e.id=${literal(e.id)};`));}
export function assertUndrawn(e){const r=drawFacts(e);assert.equal(r.first,false);assert.equal(r.active,false);for(const field of ["runs","roster","assignments","receipts"])assert.equal(r[field],0);}
export async function authenticatedCommitSql(user,args){
 const {data}=await user.client.auth.getSession();const claims=JSON.parse(Buffer.from(data.session.access_token.split(".")[1],"base64url").toString());
 const quote=s=>"'"+s.replaceAll("'","''")+"'";
 return `set local role authenticated;select set_config('request.jwt.claims',${quote(JSON.stringify(claims))},true);do $draw$ begin perform public.commit_initial_draw(${quote(args.envelope.p_payload)},${literal(args.envelope.p_key_id)},${quote(args.envelope.p_mac)});end $draw$;`;
}
// Independently hold real transaction locks and observe the live blocking graph.
// Never return/print the SQL or its sensitive input/error output.
export async function heldDrawSql(source,operations,{releaseSql="",rollback=false,beforeRelease}={}){
 const p=spawn("docker",["exec","-i","supabase_db_anygift","psql","-X","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-At"],{windowsHide:true,stdio:["pipe","pipe","pipe"]});
 const closed=once(p,"close");let pid=0,output="",running=[],observed=0;
 const ready=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("Held draw transaction did not reach its checkpoint; SQL details withheld")),12000);p.stdout.on("data",v=>{output+=v.toString();const match=output.match(/DRAW_HELD:([0-9]+)/);if(match){pid=Number(match[1]);clearTimeout(timer);resolve();}});p.on("error",()=>{clearTimeout(timer);reject(new Error("Local held transaction unavailable"));});});
 p.stderr.on("data",()=>{});p.stdin.write(`begin;${source}\nselect 'DRAW_HELD:'||pg_backend_pid();\n`);
 try{
  await ready;running=operations.map(op=>Promise.resolve(op()));
  for(let i=0;i<100;i++){
   observed=Number(sql(`with recursive blocked(pid) as(select pid from pg_stat_activity where ${pid}=any(pg_blocking_pids(pid)) union select a.pid from pg_stat_activity a join blocked b on b.pid=any(pg_blocking_pids(a.pid))) select count(distinct pid) from blocked;`));
   if(observed>=operations.length)break;await new Promise(r=>setTimeout(r,20));
  }
  if(beforeRelease&&observed>=operations.length)await beforeRelease({pid});
 }finally{p.stdin.end(`${releaseSql}\n${rollback?"rollback":"commit"};\n`);await closed;}
 const results=await Promise.all(running);assert.ok(observed>=operations.length,"Actual independent backends waited on held draw/account locks");return results;
}
