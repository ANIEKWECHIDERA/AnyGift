import "server-only";
export type Exclusion = {giverId:string;recipientId:string};
export type MatchingInput = {eventId:string;memberIds:string[];exclusions:Exclusion[]};
const identifier=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function record(value:unknown):value is Record<string,unknown>{return typeof value==="object"&&value!==null&&!Array.isArray(value);}
export function validInput(value:unknown):value is MatchingInput{
 if(!record(value)||Object.keys(value).sort().join(",")!=="eventId,exclusions,memberIds"||typeof value.eventId!=="string"||!identifier.test(value.eventId))return false;
 const members=value.memberIds,edges=value.exclusions;
 if(!Array.isArray(members)||members.length<3||members.length>50||!Array.from(members).every(id=>typeof id==="string"&&identifier.test(id))||new Set(members).size!==members.length||!Array.isArray(edges)||edges.length>2450)return false;
 const roster=new Set(members),seen=new Set<string>();
 for(const edge of edges){if(!record(edge)||Object.keys(edge).sort().join(",")!=="giverId,recipientId"||typeof edge.giverId!=="string"||typeof edge.recipientId!=="string"||!roster.has(edge.giverId)||!roster.has(edge.recipientId)||edge.giverId===edge.recipientId)return false;const key=edge.giverId+":"+edge.recipientId;if(seen.has(key))return false;seen.add(key);}
 return true;
}
