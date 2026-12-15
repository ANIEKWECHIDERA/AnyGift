import {randomUUID} from "node:crypto";
import {readFileSync,writeFileSync,renameSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {health} from "./supabase-local.mjs";
// Local physical administrator setup, never imported by the application. No
// key is accepted on argv, printed, committed or sent through PostgREST.
try{
 await health();
 const ignored=spawnSync("git",["check-ignore","--quiet",".env.local"],{windowsHide:true});
 if(ignored.status!==0)throw new Error("Local environment must be Git-ignored");
 const source=readFileSync(".env.local","utf8"),rotate=process.argv.slice(2);
 if(rotate.some(a=>a!=="--rotate"))throw new Error("Use disclosure:configure or disclosure:configure -- --rotate");
 if(!rotate.length&&/^ANYGIFT_DISCLOSURE_ATTESTATION_KEY=/m.test(source))throw new Error("Draw authority is already configured. Use --rotate deliberately, then restart the app");
 const id=randomUUID();
 // Generate inside PostgreSQL: statement/error logging never contains a key
 // literal. Capture the RETURNING value in memory only, without echoing it.
 const input=`begin;delete from private.disclosure_attestation_keys;insert into private.disclosure_attestation_keys(id,secret) values('${id}',extensions.gen_random_bytes(32)) returning encode(secret,'hex');commit;`;
 const result=spawnSync("docker",["exec","-i","supabase_db_anygift","psql","-X","-At","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],{input,encoding:"utf8",windowsHide:true});
 if(result.status!==0)throw new Error("Local disclosure key installation failed; details withheld");
 const key=result.stdout.split(/\r?\n/).find(line=>/^[0-9a-f]{64}$/.test(line));if(!key)throw new Error("Local disclosure key result unavailable");
 const env=source.replace(/^ANYGIFT_DISCLOSURE_(?:KEY_ID|ATTESTATION_KEY)=.*\r?\n?/gm,"").trimEnd()+`\nANYGIFT_DISCLOSURE_KEY_ID=${id}\nANYGIFT_DISCLOSURE_ATTESTATION_KEY=${key}\n`;
 writeFileSync(".env.local.tmp",env,{encoding:"utf8",mode:0o600});renameSync(".env.local.tmp",".env.local");
 console.log("Local disclosure authority configured without displaying credentials. Restart the application. Unaccepted verification attestations are invalidated by rotation; existing bounded authorizations expire normally and consumed disclosures remain audited.");
}catch{console.error("Local disclosure authority configuration failed. Check health, migrations, Git exclusions and whether --rotate is required. Secret details withheld.");process.exitCode=1;}
