import "server-only";
import {randomInt} from "node:crypto";
import {performance} from "node:perf_hooks";
import {searchKernel} from "./kernel.ts";
export const productionPolicy=Object.freeze({randomAttempts:128,exactNodes:10000,milliseconds:150});
export function solveMatching(input:unknown){return searchKernel(input,productionPolicy,{integer:maximum=>randomInt(maximum),now:()=>performance.now()});}
