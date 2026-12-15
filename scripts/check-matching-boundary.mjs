import assert from "node:assert/strict";
import {readFileSync,readdirSync,existsSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
const root=process.cwd();
for(const name of ["input","validation","kernel","engine","execution","candidate-execution","server","api"]){const source=readFileSync(join(root,`src/features/matching/${name}.ts`),"utf8");assert.match(source,/import "server-only";/);assert.ok(!source.includes("Math.random"));assert.ok(!source.includes("tests/support"));}
const tracePath=join(root,".next/server/app/api/v1/events/[id]/draw/feasibility/route.js.nft.json"),trace=JSON.parse(readFileSync(tracePath,"utf8")),files=new Set(trace.files.map(name=>resolve(dirname(tracePath),name)));
for(const name of ["scripts/matching-worker.mjs","src/features/matching/engine.ts","src/features/matching/kernel.ts","src/features/matching/input.ts","src/features/matching/validation.ts","node_modules/server-only/package.json","node_modules/server-only/empty.js"])assert.ok(files.has(resolve(root,name)),`Worker runtime artifact is traced: ${name}`);
assert.ok([...files].every(name=>!name.includes("matching-cases.mjs")),"Deterministic test sources excluded from production trace");
const drawTracePath=join(root,".next/server/app/api/v1/events/[id]/draw/route.js.nft.json"),drawTrace=JSON.parse(readFileSync(drawTracePath,"utf8")),drawFiles=new Set(drawTrace.files.map(name=>resolve(dirname(drawTracePath),name)));
for(const name of ["scripts/draw-candidate-worker.mjs","src/features/matching/engine.ts","src/features/matching/validation.ts","node_modules/server-only/empty.js"])assert.ok(drawFiles.has(resolve(root,name)),`Draw worker runtime artifact is traced: ${name}`);
const localEnv=existsSync(join(root,".env.local"))?readFileSync(join(root,".env.local"),"utf8"):"",signingKey=process.env.ANYGIFT_DRAW_ATTESTATION_KEY??localEnv.match(/^ANYGIFT_DRAW_ATTESTATION_KEY=([0-9a-f]{64})$/m)?.[1];
const disclosureKey=process.env.ANYGIFT_DISCLOSURE_ATTESTATION_KEY??localEnv.match(/^ANYGIFT_DISCLOSURE_ATTESTATION_KEY=([0-9a-f]{64})$/m)?.[1];
let checked=0;
function inspect(directory){for(const entry of readdirSync(directory,{withFileTypes:true})){const path=join(directory,entry.name);if(entry.isDirectory())inspect(path);else if(entry.name.endsWith(".js")){checked++;const source=readFileSync(path,"utf8");for(const token of ["Invalid internal random source","anygift.draw.initial.v1","ANYGIFT_DRAW_ATTESTATION_KEY","draw-candidate-worker.mjs","anygift.assignment.disclosure.v1","ANYGIFT_DISCLOSURE_ATTESTATION_KEY",...(disclosureKey?[disclosureKey]:[]),...(signingKey?[signingKey]:[])])assert.ok(!source.includes(token),"Server solver/provenance absent from actual browser chunks");}}}
inspect(join(root,".next/static"));assert.ok(checked>0);
console.log(`Matching server-only imports, worker output tracing and ${checked} actual browser chunks verified; no test random source or matching kernel shipped to clients.`);
