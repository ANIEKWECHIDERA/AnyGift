export const memberId=i=>`52520000-0000-4000-8000-${String(i+1).padStart(12,"0")}`;
export function matchingCase(n,allowed){const memberIds=Array.from({length:n},(_,i)=>memberId(i)),exclusions=[];for(let g=0;g<n;g++)for(let r=0;r<n;r++)if(g!==r&&allowed&&!allowed(g,r))exclusions.push({giverId:memberIds[g],recipientId:memberIds[r]});return {eventId:"52520000-0000-4000-8000-999999999999",memberIds,exclusions};}
// Determinism is confined to test support; production only uses crypto.randomInt.
export function testRandom(seed=1){let state=seed>>>0;return maximum=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%maximum;};}
export function branchPressure(n){
 const groups=[];let start=0,remaining=n-2;
 while(remaining>0){const size=remaining>8?6:remaining;groups.push({start,size});start+=size;remaining-=size;}
 return matchingCase(n,(g,r)=>{if(g>=n-2)return r>=n-2;const group=groups.find(x=>g>=x.start&&g<x.start+x.size);return r===group.start+(g-group.start+1)%group.size||r===group.start+(g-group.start+group.size-1)%group.size;});
}
export function oracle(input){
 const ids=input.memberIds,n=ids.length,excluded=new Set(input.exclusions.map(e=>`${e.giverId}:${e.recipientId}`));let count=0;
 function permute(prefix,remaining){if(!remaining.length){for(let g=0;g<n;g++){const r=prefix[g];if(g===r||prefix[r]===g||excluded.has(`${ids[g]}:${ids[r]}`))return;}count++;return;}for(let i=0;i<remaining.length;i++)permute([...prefix,remaining[i]],[...remaining.slice(0,i),...remaining.slice(i+1)]);}
 permute([],Array.from({length:n},(_,i)=>i));return count;
}
