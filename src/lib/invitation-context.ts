import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export const contextIdentifier=(value:string)=>createHash("sha256").update(value).digest("hex");
export const invitationCookie = "anygift-invitation-context";
export const contextSeconds = 900;
export function validateContextSecret(value: string | undefined) {
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value) || Buffer.from(value,"base64url").length!==32 || Buffer.from(value,"base64url").toString("base64url")!==value) throw new Error("Configure INVITATION_CONTEXT_SECRET with 32 random base64url bytes.");
  return value;
}
const purpose=Buffer.from("anygift-invitation-continuation-v1");
function validToken(value:unknown):value is string {return typeof value==="string"&&/^[A-Za-z0-9_-]{43}$/.test(value)&&Buffer.from(value,"base64url").length===32&&Buffer.from(value,"base64url").toString("base64url")===value;}
export function signInvitationContext(token: string,secret: string,now=Date.now()) {
  if (!validToken(token)) throw new Error("Invalid invitation context.");
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",Buffer.from(validateContextSecret(secret),"base64url"),iv);cipher.setAAD(purpose);
  const payload=Buffer.from(JSON.stringify({v:1,token,exp:Math.floor(now/1000)+contextSeconds}));
  const encrypted=Buffer.concat([cipher.update(payload),cipher.final()]);
  return `v1.${iv.toString("base64url")}.${encrypted.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}`;
}
export function readInvitationContext(value: string | undefined,secret: string,now=Date.now()): string | null {
  try {
    if (!value || value.length>512)return null;
    const parts=value.split(".");if(parts.length!==4||parts[0]!=="v1")return null;
    const iv=Buffer.from(parts[1],"base64url"),tag=Buffer.from(parts[3],"base64url");if(iv.length!==12||tag.length!==16)return null;
    const decipher=createDecipheriv("aes-256-gcm",Buffer.from(validateContextSecret(secret),"base64url"),iv);decipher.setAAD(purpose);decipher.setAuthTag(tag);
    const data=JSON.parse(Buffer.concat([decipher.update(Buffer.from(parts[2],"base64url")),decipher.final()]).toString("utf8"));
    const seconds=Math.floor(now/1000);
    return data.v===1 && validToken(data.token) && Number.isInteger(data.exp) && data.exp>seconds && data.exp<=seconds+contextSeconds ? data.token : null;
  } catch {return null;}
}
