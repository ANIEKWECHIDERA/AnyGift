import {spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {registrationSql as sql,literal} from "./registration-concurrency.mjs";
// Hold a real uncommitted transaction in an independent PostgreSQL backend.
// Reads must complete before release; optional JWT mutations must demonstrably
// wait on this backend. No production function is instrumented or delayed.
export async function heldReadinessChange(eventId,{mutation,change="",readTimeout=5000},read){
 const locker=spawn("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{windowsHide:true,stdio:["pipe","pipe","pipe"]});
 const closed=once(locker,"close");let pid=0,write;
 const ready=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("Snapshot fixture lock unavailable")),10000);let output="";locker.stdout.on("data",chunk=>{output+=chunk;const match=output.match(/READINESS_READY:(\d+)/);if(match){pid=Number(match[1]);clearTimeout(timer);resolve();}});locker.on("error",()=>{clearTimeout(timer);reject(new Error("Local snapshot fixture unavailable"));});});
 locker.stdin.write(`begin;${change||`select id from public.events where id=${literal(eventId)} for update;`}select 'READINESS_READY:'||pg_backend_pid();\n`);
 try{
  await ready;
  if(mutation){write=Promise.resolve(mutation());let blocked=false;
   for(let attempt=0;attempt<100;attempt++){blocked=Number(sql(`with recursive waiting(pid) as (select pid from pg_stat_activity where ${pid}=any(pg_blocking_pids(pid)) union select a.pid from pg_stat_activity a join waiting w on w.pid=any(pg_blocking_pids(a.pid))) select count(distinct pid) from waiting;`))>0;if(blocked)break;await new Promise(resolve=>setTimeout(resolve,40));}
   assert.ok(blocked,"Genuine JWT mutation observed waiting on the independent transaction");
  }
  let timer;try{await Promise.race([read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Informational readiness read unexpectedly blocked")),readTimeout);})]);}finally{clearTimeout(timer);}
 }finally{locker.stdin.end("commit;\n");const [code]=await closed;assert.equal(code,0,"Scoped fixture transaction committed");}
 if(write)return await write;
}
