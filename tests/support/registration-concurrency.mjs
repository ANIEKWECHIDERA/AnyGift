import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
export const literal=id=>{assert.match(id,/^[a-f0-9-]{36}$/);return `'${id}'`;};
export function registrationSql(input){
  const r=spawnSync("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{input,encoding:"utf8",windowsHide:true});
  if(r.status!==0)throw new Error("Scoped registration fixture SQL failed; details withheld");return r.stdout.trim();
}
export async function concurrentOnEvent(id,operations,{releaseSql=""}={}){
  const locker=spawn("docker",["exec","-i","supabase_db_anygift","psql","-U","postgres","-d","postgres","-X","-v","ON_ERROR_STOP=1","-At"],{windowsHide:true,stdio:["pipe","pipe","pipe"]});
  let lockerPid=0;
  const closed=once(locker,"close"),ready=new Promise((resolve,reject)=>{
    let output="";const timer=setTimeout(()=>reject(new Error("Event lock fixture unavailable")),10000);
    locker.stdout.on("data",data=>{output+=data.toString();const match=output.match(/REGISTRATION_LOCK_READY:([0-9]+)/);if(match){lockerPid=Number(match[1]);clearTimeout(timer);resolve();}});
    locker.on("error",()=>{clearTimeout(timer);reject(new Error("Local event lock unavailable"));});
  });
  locker.stdin.write(`begin;select id from public.events where id=${literal(id)} for update;select 'REGISTRATION_LOCK_READY:'||pg_backend_pid();\n`);
  let running=[];let observed=0;
  try{
    // PostgREST builders are lazy thenables; assimilate them now, before the
    // lock-observation loop, so the HTTP requests actually begin concurrently.
    await ready;running=operations.map(op=>Promise.resolve(op()));
    // Both genuine JWT HTTP calls must be in distinct PostgreSQL backends and
    // blocked on this parent before release; no sequential-loop safety claim.
    for(let attempt=0;attempt<80;attempt++){
      await new Promise(resolve=>setTimeout(resolve,40));
      assert.ok(Number.isInteger(lockerPid)&&lockerPid>0);
      observed=Number(registrationSql(`with recursive blocked(pid) as (
        select pid from pg_stat_activity where ${lockerPid}=any(pg_blocking_pids(pid))
        union select a.pid from pg_stat_activity a join blocked b on b.pid=any(pg_blocking_pids(a.pid)))
        select count(distinct pid) from blocked where pid<>${lockerPid};`));
      if(observed>=operations.length)break;
    }
  }finally{locker.stdin.end(`${releaseSql}\ncommit;\n`);await closed;}
  const results=await Promise.all(running);assert.ok(observed>=operations.length,"Distinct concurrent waiting PostgreSQL connections observed");return results;
}
