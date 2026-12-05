import test from "node:test";
import assert from "node:assert/strict";
import {checkedGiftConfig,productUrl,validCompletion,giftLimits} from "../../src/features/gifting/model.ts";
test("gifting drafts and explicit completion never infer Surprise me",()=>{
 const empty=checkedGiftConfig({});assert.equal(empty.gift_preference_mode,null);assert.equal(validCompletion(empty),false);
 assert.equal(validCompletion(checkedGiftConfig({gift_preference_mode:"surprise"})),true);assert.equal(validCompletion(checkedGiftConfig({gift_preference_mode:"wishlist"})),false);
 assert.equal(checkedGiftConfig({gift_preference_mode:"surprise",wishlist_items:[{item_name:"Fictional",display_order:1}]}),null);
});
test("optional Unicode preferences and item names respect exact character bounds",()=>{
 const c=checkedGiftConfig({gift_preference_mode:"wishlist",favourite_colours:[" \u9752 ","Green"],hobbies:"\u041a\u043d\u0438\u0433\u0438\nGardening",wishlist_items:[{item_name:"\ud83c\udf81".repeat(120),display_order:1}]});assert.ok(c);assert.equal(validCompletion(c),true);assert.deepEqual(c.favourite_colours,["\u9752","Green"]);
 for(const [field,limit] of Object.entries(giftLimits)){assert.ok(checkedGiftConfig({[field]:"x".repeat(limit)}));assert.equal(checkedGiftConfig({[field]:"x".repeat(limit+1)}),null);}
 for(const value of [" ","\u00a0",null,"x\u0001","\ud800"])assert.equal(checkedGiftConfig({gift_preference_mode:"wishlist",wishlist_items:[{item_name:value,display_order:1}]}),null);
 assert.equal(checkedGiftConfig({favourite_colours:Array(11).fill("Green")}),null);assert.equal(checkedGiftConfig({favourite_colours:["x".repeat(41)]}),null);
});
test("product URLs canonicalise ordinary international HTTP links without fetching",()=>{
 assert.equal(productUrl(" HTTP://EXAMPLE.TEST:80/gift "),"http://example.test/gift");assert.equal(productUrl("https://\u4f8b\u3048.\u30c6\u30b9\u30c8/\u9676\u5668"),"https://xn--r8jz45g.xn--zckzah/%E9%99%B6%E5%99%A8");
 assert.equal(productUrl("https://[2001:db8::1]:443/"),"https://[2001:db8::1]/");assert.equal(productUrl("https://example.test/a gift"),"https://example.test/a%20gift");assert.equal(productUrl(""),null);
});
test("URL validation rejects credentials, parser bypasses, malformed escapes and unsafe schemes",()=>{
 for(const url of ["javascript:alert(1)","data:text/html,test","file:///test","//example.test","https:///example.test","https://user:pass@example.test","https://@example.test","https://%65xample.test","https://example.test\\evil","https://example.test/\n","\thttps://example.test/","https://example.test/%0d","https://example.test/%7f","https://example.test/%5c","https://example.test/%zz","https://example.test/%","https://999.999.999.999/","https://example.test:0/","https://example.test:99999/","https://example.test/"+"x".repeat(2048)])assert.equal(productUrl(url),undefined,`Invalid fictional URL ${JSON.stringify(url)}`);
});
test("gifting input allowlists protect ownership, item identity and bounded ordering",()=>{
 for(const field of ["id","event_id","member_id","user_id","completed_at","confirmed_epoch","version","created_at","save_receipt"])assert.equal(checkedGiftConfig({[field]:"forged"}),null);
 const item={item_name:"Fictional",display_order:1};for(const wishlist_items of [[item,{...item,item_name:"Another"}],[{...item,display_order:0}],[{...item,display_order:5}],[{...item,id:"bad"}],[{...item,profile_id:"forged"}],Array.from({length:5},(_,i)=>({...item,display_order:i+1}))])assert.equal(checkedGiftConfig({gift_preference_mode:"wishlist",wishlist_items}),null);
});
