import {parentPort,workerData} from "node:worker_threads";
import {solveMatching} from "../src/features/matching/engine.ts";
// Trusted internal transport only. No metrics, seed, environment-controlled
// execution or test randomness. Never imported by the informational worker.
const result=solveMatching(workerData);
parentPort.postMessage({outcome:result.outcome,diagnostic:result.diagnostic,...result.outcome==="FEASIBLE"?{candidate:result.candidate}:{}});
