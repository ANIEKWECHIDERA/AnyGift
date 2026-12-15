import "server-only";
import {createHash,createHmac} from "node:crypto";
export function disclosureConfigured(){return /^[0-9a-f-]{36}$/.test(process.env.ANYGIFT_DISCLOSURE_KEY_ID??"")&&/^[0-9a-f]{64}$/.test(process.env.ANYGIFT_DISCLOSURE_ATTESTATION_KEY??"");}
/** Internal only. This attestation is never an HTTP request/response contract. */
export function attestDisclosure(actor:string,event:string,challenge:string,verification?:{session:string;email:string;code:string}){
 if(!disclosureConfigured())throw new Error("Disclosure authority unavailable");
 // GoTrue v2.199.0 hashes email+OTP with SHA224. Store/transport only a
 // SHA256 fingerprint of that provider hash, never a usable token_hash.
 const fingerprint=verification?createHash("sha256").update(createHash("sha224").update(verification.email+verification.code,"utf8").digest("hex"),"utf8").digest("hex"):null;
 const p_payload=JSON.stringify({purpose:verification?"verify_disclosure":"arm_disclosure",actor,event,challenge,...verification?{session:verification.session,otp_fingerprint:fingerprint}:{},expires:Math.floor(Date.now()/1000)+90});
 return {p_payload,p_key_id:process.env.ANYGIFT_DISCLOSURE_KEY_ID!,p_mac:createHmac("sha256",Buffer.from(process.env.ANYGIFT_DISCLOSURE_ATTESTATION_KEY!,"hex")).update("anygift.assignment.disclosure.v1\n"+p_payload,"utf8").digest("hex")};
}
