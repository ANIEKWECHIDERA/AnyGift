import "server-only";
import {validInput,type MatchingInput} from "./input.ts";
export type CandidateEdge={giverId:string;recipientId:string};
// Independent set-based verification; never consults the solver's graph,
// augmenting paths, reciprocal detection or branch state.
export function validateCandidate(input:MatchingInput,candidate:unknown):candidate is CandidateEdge[]{
 if(!validInput(input)||!Array.isArray(candidate)||candidate.length!==input.memberIds.length)return false;
 const roster=new Set(input.memberIds),givers=new Set<string>(),recipients=new Set<string>(),pairs=new Set<string>();
 const forbidden=new Set(input.exclusions.map(edge=>edge.giverId+":"+edge.recipientId));
 for(const edge of candidate){
  if(!edge||typeof edge!=="object"||Object.keys(edge).sort().join(",")!=="giverId,recipientId"||typeof edge.giverId!=="string"||typeof edge.recipientId!=="string")return false;
  const {giverId:g,recipientId:r}=edge;
  if(!roster.has(g)||!roster.has(r)||g===r||givers.has(g)||recipients.has(r)||forbidden.has(g+":"+r)||pairs.has(r+":"+g))return false;
  givers.add(g);recipients.add(r);pairs.add(g+":"+r);
 }
 return givers.size===roster.size&&recipients.size===roster.size;
}
