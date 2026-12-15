import test from "node:test";
import assert from "node:assert/strict";
import {messageText,position,messageProjection,conversationList,sentMessage,messagePage,ownRead,reportReceipt} from "../../src/features/messaging/model.ts";
const id="f0610000-0000-4000-8000-000000000001",other="f0610000-0000-4000-8000-000000000002";
const message={id,position:"1",direction:"theirs",sender_label:"My Secret Santa",content:"Fictional literal text",created_at:"2026-12-15T10:00:00Z",state:"visible"};
test("messaging counts Unicode codepoints while preserving meaningful text",()=>{
 assert.equal(messageText("🎁".repeat(2000)),true);assert.equal(messageText("🎁".repeat(2001)),false);
 const text="日本語 👩‍💻\nnext\r\nline\tcolumn <script>literal</script> https://example.test";
 assert.equal(messageText(text),true);assert.equal(messageProjection({...message,content:text},"incoming").content,text);
});
test("messaging rejects blank, malformed Unicode and prohibited controls",()=>{
 for(const v of [""," \t\n\r\u0085\u00a0\u2003\u3000","\ud800","\udfff","\u0000","\u0001","\u000b","\u007f","\u009f",null,{}])assert.equal(messageText(v),false);
});
test("message positions preserve bigint boundaries without decimal or floating-point coercion",()=>{
 for(const v of ["0","1","9223372036854775807"])assert.equal(position(v),true);
 for(const v of ["9223372036854775808","01","-1","1e3","1.0",1,null])assert.equal(position(v),false);
});
test("message projection strips private IDs, request identities and moderation internals",()=>{
 const raw={...message,sender_member_id:other,client_message_id:other,user_id:other,email:"private@example.test",moderation_status:"visible"};
 const projected=messageProjection(raw,"incoming");assert.deepEqual(projected,message);
 assert.equal(messageProjection({...message,sender_label:"An identifying name"},"incoming"),null);
 assert.equal(messageProjection({...message,sender_label:"My Recipient"},"incoming"),null);
});
test("hidden message tombstones cannot carry hidden content",()=>{
 assert.equal(messageProjection({...message,state:"unavailable"},"incoming"),null);
 const m=messageProjection({...message,state:"unavailable",content:null},"incoming");assert.equal(m.content,null);
 assert.equal(m.position,"1");
});
test("incoming discovery and unrevealed outgoing perspectives cannot leak identity or unread state",()=>{
 const incoming={perspective:"incoming",label:"My Secret Santa",state:"not_started",conversation_id:null,recipient_display_name:null,unread_count:0};
 const outgoing={perspective:"outgoing",label:"My Recipient",state:"reveal_required",conversation_id:null,recipient_display_name:null,unread_count:null};
 const base={event_id:id,member_id:other,participation_epoch:"1",draw_context:"a".repeat(64),available:true,conversations:[incoming,outgoing]};
 assert.ok(conversationList(base));assert.equal(conversationList({...base,conversations:[{...incoming,recipient_display_name:"Hidden giver"},outgoing]}),null);
 assert.equal(conversationList({...base,conversations:[incoming,{...outgoing,conversation_id:id}]}),null);
 assert.equal(conversationList({...base,conversations:[incoming,{...outgoing,unread_count:1}]}),null);
 assert.equal(conversationList({...base,conversations:[incoming,incoming]}),null);
});
test("history and send projections remain bounded and omit unwanted fields",()=>{
 const page={conversation_id:other,perspective:"incoming",messages:[message],direction:"before",has_more:false,next_cursor:null};
 assert.ok(messagePage(page));assert.equal(messagePage({...page,messages:Array(51).fill(message)}),null);
 assert.equal(messagePage({...page,messages:[message,message]}),null);
 assert.deepEqual(sentMessage({conversation_id:other,perspective:"incoming",message,private_assignment_id:id}),{conversation_id:other,perspective:"incoming",message});
});
test("read and report receipts omit counterpart and moderation state",()=>{
 assert.deepEqual(ownRead({conversation_id:id,last_read_position:"1",unread_count:0,counterparty_read_position:"9"}),{conversation_id:id,last_read_position:"1",unread_count:0});
 assert.deepEqual(reportReceipt({report_id:id,submitted:true,reporter_id:other,review_status:"reviewed",explanation:"Private"}),{report_id:id,submitted:true});
});
