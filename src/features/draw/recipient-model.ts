import {checkedGiftConfig,validCompletion,type GiftConfig} from "@/features/gifting/model";
export type RecipientProfile={event_id:string;member_id:string;participation_epoch:string;draw_context:string;recipient_display_name:string|null;preferences_available:boolean;preferences:GiftConfig|null};
/** Explicit projection: neither profile/item identities nor save receipts. */
export function recipientProfile(value:unknown):RecipientProfile|null{
 if(!value||typeof value!=="object")return null;
 const v=value as Record<string,unknown>;
 if(typeof v.event_id!=="string"||typeof v.member_id!=="string"||typeof v.participation_epoch!=="string"||typeof v.draw_context!=="string"||typeof v.preferences_available!=="boolean"||(v.recipient_display_name!==null&&typeof v.recipient_display_name!=="string"))return null;
 const p=v.preferences_available?checkedGiftConfig(v.preferences):null;
 if(v.preferences_available&&(!p||!validCompletion(p)))return null;
 return {event_id:v.event_id,member_id:v.member_id,participation_epoch:v.participation_epoch,draw_context:v.draw_context,recipient_display_name:v.recipient_display_name,preferences_available:v.preferences_available,preferences:p?{...p,wishlist_items:p.wishlist_items.map(({item_name,description,product_url,display_order})=>({item_name,description,product_url,display_order}))}:null};
}
