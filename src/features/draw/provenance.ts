import "server-only";
import {createHmac} from "node:crypto";
import type {CandidateEdge} from "../matching/validation.ts";
export type DrawSnapshot={event_id:string;event_version:number;input_context:string;roster:{member_id:string;epoch:string}[];members:{member_id:string}[];applicable_exclusions:{giver_member_id:string;recipient_member_id:string}[]};
export function drawAuthorityConfigured(){return /^[0-9a-f-]{36}$/.test(process.env.ANYGIFT_DRAW_KEY_ID??"")&&/^[0-9a-f]{64}$/.test(process.env.ANYGIFT_DRAW_ATTESTATION_KEY??"");}
export function attestDraw(actor:string,requestId:string,snapshot:DrawSnapshot,candidate:CandidateEdge[]){
 if(!drawAuthorityConfigured())throw new Error("Draw authority unavailable");
 const p_payload=JSON.stringify({purpose:"initial_draw",actor,event:snapshot.event_id,request_id:requestId,expected_version:snapshot.event_version,confirmed:true,
  input_context:snapshot.input_context,roster:[...snapshot.roster].sort((a,b)=>a.member_id.localeCompare(b.member_id)),
  candidate:[...candidate].sort((a,b)=>a.giverId.localeCompare(b.giverId)).map(e=>({giver_member_id:e.giverId,recipient_member_id:e.recipientId})),
  algorithm:"anygift-permutation-v1",expires:Math.floor(Date.now()/1000)+90});
 return {p_payload,p_key_id:process.env.ANYGIFT_DRAW_KEY_ID!,p_mac:createHmac("sha256",Buffer.from(process.env.ANYGIFT_DRAW_ATTESTATION_KEY!,"hex")).update("anygift.draw.initial.v1\n"+p_payload,"utf8").digest("hex")};
}
