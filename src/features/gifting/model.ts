import type {Registration} from "@/features/registration/model";
// Pure canonical input contract, shared by the server API and participant
// forms. PostgreSQL independently enforces the persisted representation.
export type GiftMode="wishlist"|"surprise";
export type WishlistInput={id?:string;item_name:string;description:string|null;product_url:string|null;display_order:number};
export type GiftConfig={gift_preference_mode:GiftMode|null;favourite_colours:string[];hobbies:string|null;favourite_brands:string|null;clothing_size:string|null;shoe_size:string|null;gifts_to_avoid:string|null;gift_restrictions:string|null;personal_note:string|null;wishlist_items:WishlistInput[]};
export type GiftProfile=Omit<GiftConfig,"wishlist_items">&{id:string;version:number;completed_at:string|null;created_at:string;updated_at:string};
export type OwnGifting={event_id:string;event_version:number;member_id:string;participation_epoch:number;state:"not_started"|"incomplete"|"complete";requires_confirmation:boolean;profile:GiftProfile|null;wishlist_items:(WishlistInput&{id:string;created_at:string;updated_at:string})[]};
export type GiftingIndicators={event_id:string;event_version:number;participants:{member_id:string;state:OwnGifting["state"]}[];counts:Record<OwnGifting["state"],number>};
export const giftLimits={hobbies:500,favourite_brands:300,clothing_size:80,shoe_size:80,gifts_to_avoid:500,gift_restrictions:500,personal_note:1000} as const;
const identifier=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const plainObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const trim=(v:string)=>v.replace(/^[\s\u0085]+|[\s\u0085]+$/gu,"");
function optionalText(v:unknown,limit:number,multiline=true):string|null|undefined{
 if(v===undefined||v===null)return null;if(typeof v!=="string"||/[\ud800-\udfff]/u.test(v))return undefined;
 const result=trim(v);if(!result)return null;
 return [...result].length>limit||(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/ : /[\u0000-\u001f\u007f-\u009f]/).test(result) ? undefined : result;
}
export {optionalText as giftText};
/** Never fetch or follow this URL. Canonicalise it for plain external linking. */
export function productUrl(value:unknown):string|null|undefined{
 if(value===undefined||value===null||value==="")return null;if(typeof value!=="string"||/[\u0000-\u001f\u007f-\u009f\\]/.test(value)||/[\ud800-\udfff]/u.test(value))return undefined;
 const raw=trim(value);if(!raw)return null;
 if(raw.length>2048||!/^https?:\/\/[^/]/i.test(raw)||/%(?![0-9a-f]{2})/i.test(raw)||/%(0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(raw))return undefined;
 const authority=raw.match(/^https?:\/\/([^/?#]+)/i)?.[1];if(!authority||/[@%]/.test(authority))return undefined;
 try{
  const url=new URL(raw);if(!["http:","https:"].includes(url.protocol)||url.username||url.password||!url.hostname||url.port==="0")return undefined;
  if(!url.hostname.startsWith("[")&&(!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(url.hostname)||/(^|\.)-|-(\.|$)|\.\./.test(url.hostname)))return undefined;
  return url.href.length<=2048 ? url.href : undefined;
 }catch{return undefined;}
}
export function checkedGiftConfig(value:unknown):GiftConfig|null{
 if(!plainObject(value)||Object.keys(value).some(k=>!["gift_preference_mode","favourite_colours","wishlist_items",...Object.keys(giftLimits)].includes(k)))return null;
 const mode=value.gift_preference_mode??null;if(mode!==null&&mode!=="wishlist"&&mode!=="surprise")return null;
 const colours=value.favourite_colours??[];if(!Array.isArray(colours)||colours.length>10||value.favourite_colours===null)return null;
 const normalizedColours:string[]=[];for(const colour of colours){const text=optionalText(colour,40,false);if(!text)return null;normalizedColours.push(text);}
 const preferences={} as Record<keyof typeof giftLimits,string|null>;
 for(const [key,limit] of Object.entries(giftLimits)){const text=optionalText(value[key],limit,!["clothing_size","shoe_size"].includes(key));if(text===undefined)return null;preferences[key as keyof typeof giftLimits]=text;}
 const rawItems=value.wishlist_items??[];if(!Array.isArray(rawItems)||rawItems.length>4||value.wishlist_items===null)return null;
 const items:WishlistInput[]=[],positions=new Set<number>(),ids=new Set<string>();
 for(const item of rawItems){
  if(!plainObject(item)||Object.keys(item).some(k=>!["id","item_name","description","product_url","display_order"].includes(k)))return null;
  const name=optionalText(item.item_name,120,false),description=optionalText(item.description,500),url=productUrl(item.product_url),slot=item.display_order;
  if(!name||description===undefined||url===undefined||!Number.isInteger(slot)||Number(slot)<1||Number(slot)>4||positions.has(Number(slot)))return null;
  positions.add(Number(slot));if(item.id!==undefined){if(!identifier(item.id)||ids.has(item.id.toLowerCase()))return null;ids.add(item.id.toLowerCase());}
  items.push({...(item.id===undefined?{}:{id:(item.id as string).toLowerCase()}),item_name:name,description,product_url:url,display_order:Number(slot)});
 }
 if(mode!=="wishlist"&&items.length)return null;
 return {gift_preference_mode:mode,favourite_colours:normalizedColours,...preferences,wishlist_items:items.sort((a,b)=>a.display_order-b.display_order)};
}
export function validCompletion(config:GiftConfig){return config.gift_preference_mode==="surprise" ? config.wishlist_items.length===0 : config.gift_preference_mode==="wishlist"&&config.wishlist_items.length>=1&&config.wishlist_items.length<=4;}

// Participant form snapshots and recovery rules share this canonical model.
export type Idea={key:string;id?:string;item_name:string;description:string;product_url:string;display_order:number};
export type GiftDraft={gift_preference_mode:GiftMode|null;items:Idea[];favourite_colours:string[];colour_input:string}&Record<keyof typeof giftLimits,string>;
export type GiftErrors=Record<string,string>;
export function emptyGiftDraft():GiftDraft{return {gift_preference_mode:null,items:[],favourite_colours:[],colour_input:"",hobbies:"",favourite_brands:"",clothing_size:"",shoe_size:"",gifts_to_avoid:"",gift_restrictions:"",personal_note:""};}
export function giftDraftFrom(data:OwnGifting):GiftDraft{
 const draft=emptyGiftDraft(),p=data.profile;if(p){draft.gift_preference_mode=p.gift_preference_mode;draft.favourite_colours=[...p.favourite_colours];for(const key of Object.keys(giftLimits) as (keyof typeof giftLimits)[])draft[key]=p[key]??"";}
 draft.items=data.wishlist_items.map(item=>({key:`saved:${item.id}`,id:item.id,item_name:item.item_name,description:item.description??"",product_url:item.product_url??"",display_order:item.display_order}));return draft;
}
export function draftFingerprint(draft:GiftDraft){return JSON.stringify({...draft,items:draft.items.map(({id,item_name,description,product_url,display_order})=>({id,item_name,description,product_url,display_order}))});}
export function giftConfigFrom(draft:GiftDraft):GiftConfig|null{
 const fields=Object.fromEntries(Object.keys(giftLimits).map(key=>[key,draft[key as keyof typeof giftLimits]]));
 return checkedGiftConfig({...fields,gift_preference_mode:draft.gift_preference_mode,favourite_colours:draft.favourite_colours,
  wishlist_items:draft.items.map(({id,item_name,description,product_url,display_order})=>({...id?{id}:{},item_name,description,product_url,display_order}))});
}
export function validateGiftDraft(draft:GiftDraft,complete:boolean){
 const errors:GiftErrors={};
 if(draft.colour_input.trim())errors.colour_input="Choose Add colour to include this entry, or clear it before saving.";
 for(const [key,maximum] of Object.entries(giftLimits)){if(optionalText(draft[key as keyof typeof giftLimits],maximum,!["clothing_size","shoe_size"].includes(key))===undefined)errors[key]=`Use up to ${maximum} characters without unsupported control characters.`;}
 for(const item of draft.items){
  if(!optionalText(item.item_name,120,false))errors[`${item.key}:item_name`]="Give this suggestion a meaningful name of up to 120 characters.";
  if(optionalText(item.description,500)===undefined)errors[`${item.key}:description`]="Use up to 500 characters without unsupported controls.";
  if(productUrl(item.product_url)===undefined)errors[`${item.key}:product_url`]="Use an absolute HTTP or HTTPS link without credentials or unsafe characters (maximum 2,048 stored characters).";
 }
 const config=giftConfigFrom(draft);
 if(!config&&!Object.keys(errors).length)errors.mode="Check the mode, colours and four suggestion limit.";
 if(complete&&config&&!validCompletion(config))errors.mode=draft.gift_preference_mode==="wishlist"?"Add at least one valid suggestion before completing, or explicitly choose Surprise me.":"Choose Wishlist or Surprise me before completing your profile.";
 return {config,errors,valid:!!config&&!Object.keys(errors).length};
}
export function sameGiftingPeriod(a:OwnGifting,b:OwnGifting){return a.event_id===b.event_id&&a.member_id===b.member_id&&a.participation_epoch===b.participation_epoch;}
export function canRefreshGiftEvent(a:OwnGifting,b:OwnGifting){return sameGiftingPeriod(a,b)&&a.profile?.id===b.profile?.id&&a.profile?.version===b.profile?.version&&draftFingerprint(giftDraftFrom(a))===draftFingerprint(giftDraftFrom(b));}
export function giftingIsAvailable(r:Registration){return r.membership.is_participant&&r.membership.membership_status==="accepted"&&["approved","not_required"].includes(r.membership.approval_status)&&["registration_open","registration_closed"].includes(r.event.status);}
export type GiftStatus=Pick<OwnGifting,"state"|"requires_confirmation">&{profile:Pick<GiftProfile,"completed_at">|null};
export function giftStatus(data:OwnGifting):GiftStatus{return {state:data.state,requires_confirmation:data.requires_confirmation,profile:data.profile?{completed_at:data.profile.completed_at}:null};}
export function giftAction(data:GiftStatus){return data.state==="not_started"?"Create gifting profile":data.state==="complete"?"View or edit gifting profile":data.requires_confirmation&&data.profile?.completed_at?"Review and confirm":"Continue gifting profile";}
export function compactIdeas(items:Idea[]){return items.map((item,index)=>({...item,display_order:index+1}));}
