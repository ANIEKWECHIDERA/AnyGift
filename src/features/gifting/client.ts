import type {OwnGifting} from "./model";
export class GiftRequestError extends Error {
 constructor(message:string,public status:number,public code:string){super(message);}
}
export async function giftRequest(path:string,body?:string,scope?:Pick<OwnGifting,"member_id"|"participation_epoch">):Promise<OwnGifting>{
 const headers:Record<string,string>={"Content-Type":"application/json"};if(scope){headers["X-AnyGift-Member"]=scope.member_id;headers["X-AnyGift-Period"]=String(scope.participation_epoch);}
 let response:Response;try{response=await fetch(path,{method:body?"PUT":"GET",headers:body?headers:undefined,body,cache:"no-store"});}catch{throw new GiftRequestError("The result could not be confirmed. Your submitted request is kept in this tab for a safe retry.",503,"UNCONFIRMED");}
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.success)throw new GiftRequestError(result?.error?.message||"Gifting information could not be loaded or saved. Retry or review the saved result.",response.status>=500||response.ok?503:response.status,result?.error?.code||"UNCONFIRMED");
 const data=result.data as OwnGifting;
 if(!data||!data.event_id||!data.member_id||!["not_started","incomplete","complete"].includes(data.state)||!Array.isArray(data.wishlist_items))throw new GiftRequestError("The server result is unconfirmed. Retry the same save or review your saved profile.",503,"UNCONFIRMED");
 return data;
}
export const giftAccessLost=(error:unknown)=>error instanceof GiftRequestError&&([401,403,404].includes(error.status)||["GIFTING_UNAVAILABLE","GIFTING_CONTEXT_CHANGED"].includes(error.code));
