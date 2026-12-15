import {readFileSync,lstatSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {resolve,sep} from "node:path";
import {status} from "./supabase-local.mjs";
// Local, read-only verification. Never print a credential or CLI status body.
try{
 const root=process.cwd(),values=status(),url=new URL(values.API_URL);
 if(!["127.0.0.1","localhost","[::1]"].includes(url.hostname))throw new Error("Only the local stack may supply comparison values");
 const env=readFileSync(".env.local","utf8"),protectedValues=[];
 for(const name of ["INVITATION_CONTEXT_SECRET","ANYGIFT_DRAW_ATTESTATION_KEY","ANYGIFT_DISCLOSURE_ATTESTATION_KEY"]){const value=env.match(new RegExp(`^${name}=(.+)$`,"m"))?.[1]?.trim();if(!value)throw new Error("Local protected configuration is incomplete");protectedValues.push(value);}
 for(const name of ["SERVICE_ROLE_KEY","SECRET_KEY","JWT_SECRET","DB_URL"])if(typeof values[name]==="string"&&values[name].length>=20)protectedValues.push(values[name]);
 const git=spawnSync("git",["ls-files","--cached","--others","--exclude-standard","-z"],{encoding:"utf8",windowsHide:true,maxBuffer:8*1024*1024});
 if(git.status!==0)throw new Error("Trackable inventory unavailable");let checked=0;
 for(const name of new Set(git.stdout.split("\0").filter(Boolean))){
  const path=resolve(root,name);if(!path.startsWith(root+sep)||!lstatSync(path).isFile())continue;
  const bytes=readFileSync(path);checked++;
  if(protectedValues.some(value=>bytes.includes(Buffer.from(value))))throw new Error(`Protected local value in trackable file: ${name}`);
  for(const token of bytes.toString("utf8").matchAll(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g)){
   let payload;try{payload=JSON.parse(Buffer.from(token[0].split(".")[1],"base64url").toString());}catch{continue;}
   if(payload?.role==="service_role"||payload?.role==="authenticated"&&payload?.session_id)throw new Error(`Privileged or session token in trackable file: ${name}`);
  }
 }
 console.log(`Private artifact check passed: ${checked} trackable files compared with ${new Set(protectedValues).size} actual local protected values; no privileged/session JWT literals. Values withheld.`);
}catch(error){console.error(error instanceof Error?error.message:"Private artifact verification failed; values withheld");process.exitCode=1;}
