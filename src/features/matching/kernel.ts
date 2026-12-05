import "server-only";
import {validInput,type MatchingInput} from "./input.ts";
import {validateCandidate,type CandidateEdge} from "./validation.ts";
export type Outcome="FEASIBLE"|"IMPOSSIBLE"|"SEARCH_LIMIT_REACHED"|"INVALID_INPUT"|"INTERNAL_ERROR";
export type Diagnostic="VALID_CONFIGURATION"|"NO_OUTGOING_EDGES"|"NO_INCOMING_EDGES"|"NO_PERFECT_MATCHING"|"RECIPROCAL_CONSTRAINTS"|"SEARCH_BUDGET"|"INVALID_INPUT"|"INTERNAL_ERROR";
export type SearchPolicy={randomAttempts:number;exactNodes:number;milliseconds:number};
export type Sources={integer:(exclusiveMax:number)=>number;now:()=>number;aborted?:()=>boolean};
export type SearchResult={outcome:Outcome;diagnostic:Diagnostic;candidate?:CandidateEdge[];metrics:{randomAttempts:number;exactNodes:number;elapsedMs:number;path:"sampling"|"exact"|"validation"}};
export function shuffle<T>(values:readonly T[],integer:Sources["integer"]):T[]{
 const copy=[...values];for(let i=copy.length-1;i>0;i--){const j=integer(i+1);if(!Number.isInteger(j)||j<0||j>i)throw new Error("Invalid internal random source");[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;
}
// Only engine.ts supplies production sources/policy. Deterministic sources live
// in tests, never request bodies, environment variables or client configuration.
export function searchKernel(value:unknown,policy:SearchPolicy,sources:Sources):SearchResult{
 const start=sources.now(),metrics:SearchResult["metrics"]={randomAttempts:0,exactNodes:0,elapsedMs:0,path:"validation"};
 const result=(outcome:Outcome,diagnostic:Diagnostic,candidate?:CandidateEdge[]):SearchResult=>({outcome,diagnostic,...candidate?{candidate}:{},metrics:{...metrics,elapsedMs:Math.max(0,sources.now()-start)}});
 const stopped=()=>Boolean(sources.aborted?.())||sources.now()-start>=policy.milliseconds;
 if(!validInput(value))return result("INVALID_INPUT","INVALID_INPUT");
 if(!Number.isInteger(policy.randomAttempts)||policy.randomAttempts<0||policy.randomAttempts>1024||!Number.isInteger(policy.exactNodes)||policy.exactNodes<0||policy.exactNodes>100000||!Number.isFinite(policy.milliseconds)||policy.milliseconds<0||policy.milliseconds>10000)return result("INVALID_INPUT","INVALID_INPUT");
 const input:MatchingInput=value,n=input.memberIds.length,index=new Map(input.memberIds.map((id,i)=>[id,i])),banned=new Set<number>();
 const forbidden=new Set(input.exclusions.map(e=>index.get(e.giverId)!*n+index.get(e.recipientId)!));
 const allowed=Array.from({length:n},(_,g)=>Array.from({length:n},(_,r)=>r).filter(r=>r!==g&&!forbidden.has(g*n+r)));
 if(allowed.some(row=>row.length===0))return result("IMPOSSIBLE","NO_OUTGOING_EDGES");
 if(Array.from({length:n},(_,r)=>allowed.every(row=>!row.includes(r))).some(Boolean))return result("IMPOSSIBLE","NO_INCOMING_EDGES");
 const candidate=(recipients:number[])=>recipients.map((r,g)=>({giverId:input.memberIds[g],recipientId:input.memberIds[r]}));
 try{
  metrics.path="sampling";
  for(let attempt=0;attempt<policy.randomAttempts;attempt++){
   if(stopped())return result("SEARCH_LIMIT_REACHED","SEARCH_BUDGET");metrics.randomAttempts++;
   const permutation=shuffle(Array.from({length:n},(_,i)=>i),sources.integer);
   if(permutation.some((r,g)=>r===g||permutation[r]===g||forbidden.has(g*n+r)))continue;
   const edges=candidate(permutation);if(!validateCandidate(input,edges))return result("INTERNAL_ERROR","INTERNAL_ERROR");return result("FEASIBLE","VALID_CONFIGURATION",edges);
  }
  metrics.path="exact";
  const graph=allowed.map(row=>shuffle(row,sources.integer)),order=shuffle(Array.from({length:n},(_,i)=>i),sources.integer);
  let visits=0,interrupted=false;
  function perfectMatching():number[]|null{
   const recipientToGiver=Array<number>(n).fill(-1);
   function augment(g:number,seen:boolean[]):boolean{
    for(const r of graph[g]){
     if((++visits&255)===0&&stopped()){interrupted=true;return false;}
     if(seen[r]||banned.has(g*n+r))continue;seen[r]=true;
     if(recipientToGiver[r]===-1||augment(recipientToGiver[r],seen)){recipientToGiver[r]=g;return true;}
     if(interrupted)return false;
    }return false;
   }
   for(const giver of order)if(!augment(giver,Array<boolean>(n).fill(false)))return null;
   const recipients=Array<number>(n).fill(-1);for(let r=0;r<n;r++)recipients[recipientToGiver[r]]=r;return recipients;
  }
  type Frame={added:number;phase:0|1|2;first:number;second:number};
  const stack:Frame[]=[{added:-1,phase:0,first:-1,second:-1}];
  const pop=()=>{const frame=stack.pop()!;if(frame.added!==-1)banned.delete(frame.added);};
  while(stack.length){
   if(stopped())return result("SEARCH_LIMIT_REACHED","SEARCH_BUDGET");
   const frame=stack[stack.length-1];
   if(frame.phase===0){
    if(metrics.exactNodes>=policy.exactNodes)return result("SEARCH_LIMIT_REACHED","SEARCH_BUDGET");metrics.exactNodes++;
    const recipients=perfectMatching();if(interrupted)return result("SEARCH_LIMIT_REACHED","SEARCH_BUDGET");
    if(!recipients){if(stack.length===1)return result("IMPOSSIBLE","NO_PERFECT_MATCHING");pop();continue;}
    const giver=recipients.findIndex((recipient,g)=>recipients[recipient]===g);
    if(giver===-1){const edges=candidate(recipients);if(!validateCandidate(input,edges))return result("INTERNAL_ERROR","INTERNAL_ERROR");return result("FEASIBLE","VALID_CONFIGURATION",edges);}
    const recipient=recipients[giver],pair=[giver*n+recipient,recipient*n+giver];
    if(sources.integer(2)===1)pair.reverse();[frame.first,frame.second]=pair;frame.phase=1;
    banned.add(frame.first);stack.push({added:frame.first,phase:0,first:-1,second:-1});
   }else if(frame.phase===1){frame.phase=2;banned.add(frame.second);stack.push({added:frame.second,phase:0,first:-1,second:-1});}
   else pop();
  }
  return result("IMPOSSIBLE","RECIPROCAL_CONSTRAINTS");
 }catch{return result("INTERNAL_ERROR","INTERNAL_ERROR");}
}
