import {parentPort,workerData} from "node:worker_threads";
import {solveMatching} from "../src/features/matching/engine.ts";
// The mathematical candidate never crosses this worker boundary for feasibility.
const result=solveMatching(workerData);
parentPort.postMessage({outcome:result.outcome,diagnostic:result.diagnostic});
