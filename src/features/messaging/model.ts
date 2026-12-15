export type Perspective = "incoming" | "outgoing";
export type Message = {id:string;position:string;direction:"mine"|"theirs";sender_label:string;content:string|null;created_at:string;state:"visible"|"unavailable"};
export type Conversation = {perspective:Perspective;label:string;state:"active"|"not_started"|"reveal_required"|"unavailable";conversation_id:string|null;recipient_display_name:string|null;unread_count:number|null};
export type ConversationList = {event_id:string;member_id:string;participation_epoch:string;draw_context:string|null;available:boolean;conversations:Conversation[]};
export type SentMessage = {conversation_id:string;perspective:Perspective;message:Message};
export type MessagePage = {conversation_id:string;perspective:Perspective;messages:Message[];direction:"before"|"after";has_more:boolean;next_cursor:string|null};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const identifier=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export const perspective=(v:unknown):v is Perspective=>v==="incoming"||v==="outgoing";
export const position=(v:unknown):v is string=>typeof v==="string"&&/^(0|[1-9][0-9]{0,18})$/.test(v)&&(v.length<19||v<="9223372036854775807");
const count=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0;
/** Preserve literal text and meaningful line breaks; never fetch its URLs. */
export function messageText(v:unknown,maximum=2000):v is string{
 return typeof v==="string"&&[...v].length<=maximum&&v.replace(/^[\s\u0085]+|[\s\u0085]+$/gu,"").length>0
  &&!(/[\ud800-\udfff]/u.test(v)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(v));
}
export function messageProjection(value:unknown,side:Perspective):Message|null{
 if(!object(value)||!identifier(value.id)||!position(value.position)||value.position==="0"||
  !["mine","theirs"].includes(String(value.direction))||!["visible","unavailable"].includes(String(value.state))||
  typeof value.created_at!=="string"||!Number.isFinite(Date.parse(value.created_at)))return null;
 const direction=value.direction as Message["direction"],state=value.state as Message["state"];
 const label=direction==="mine"?"You":side==="incoming"?"My Secret Santa":"My Recipient";
 if(value.sender_label!==label||(state==="visible"?!messageText(value.content):value.content!==null))return null;
 return {id:value.id,position:value.position,direction,sender_label:label,content:state==="visible"?String(value.content):null,created_at:value.created_at,state};
}
export function conversationList(value:unknown):ConversationList|null{
 if(!object(value)||!identifier(value.event_id)||!identifier(value.member_id)||!position(value.participation_epoch)||value.participation_epoch==="0"||
  typeof value.available!=="boolean"||!(value.draw_context===null||typeof value.draw_context==="string"&&/^[0-9a-f]{64}$/.test(value.draw_context))||
  !Array.isArray(value.conversations)||value.conversations.length!==(value.available?2:0))return null;
 const conversations:Conversation[]=[];
 for(const row of value.conversations){
  if(!object(row)||!perspective(row.perspective)||!["active","not_started","reveal_required","unavailable"].includes(String(row.state))||
   !(row.conversation_id===null||identifier(row.conversation_id))||!(row.unread_count===null||count(row.unread_count))||
   !(row.recipient_display_name===null||typeof row.recipient_display_name==="string"&&[...row.recipient_display_name].length<=200))return null;
  const label=row.perspective==="incoming"?"My Secret Santa":"My Recipient",state=row.state as Conversation["state"];
  if(row.label!==label||conversations.some(r=>r.perspective===row.perspective)||row.perspective==="incoming"&&row.recipient_display_name!==null||
   state==="active"&&!identifier(row.conversation_id)||state!=="active"&&row.conversation_id!==null||
   ["unavailable","reveal_required"].includes(state)&&(row.unread_count!==null||row.recipient_display_name!==null)||
   ["active","not_started"].includes(state)&&!count(row.unread_count))return null;
  conversations.push({perspective:row.perspective,label,state,conversation_id:row.conversation_id as string|null,recipient_display_name:row.recipient_display_name as string|null,unread_count:row.unread_count as number|null});
 }
 return {event_id:value.event_id,member_id:value.member_id,participation_epoch:value.participation_epoch,draw_context:value.draw_context as string|null,available:value.available,conversations};
}
export function sentMessage(value:unknown):SentMessage|null{
 if(!object(value)||!identifier(value.conversation_id)||!perspective(value.perspective))return null;
 const message=messageProjection(value.message,value.perspective);
 return message?{conversation_id:value.conversation_id,perspective:value.perspective,message}:null;
}
export function messagePage(value:unknown):MessagePage|null{
 if(!object(value)||!identifier(value.conversation_id)||!perspective(value.perspective)||!Array.isArray(value.messages)||value.messages.length>50||
  !["before","after"].includes(String(value.direction))||typeof value.has_more!=="boolean"||
  !(value.next_cursor===null||position(value.next_cursor)))return null;
 const messages:Message[]=[];
 for(const raw of value.messages){const m=messageProjection(raw,value.perspective);if(!m||messages.some(x=>x.id===m.id||x.position===m.position))return null;messages.push(m);}
 return {conversation_id:value.conversation_id,perspective:value.perspective,messages,direction:value.direction as MessagePage["direction"],has_more:value.has_more,next_cursor:value.next_cursor as string|null};
}
export function ownRead(value:unknown){
 return object(value)&&identifier(value.conversation_id)&&position(value.last_read_position)&&count(value.unread_count)
  ?{conversation_id:value.conversation_id,last_read_position:value.last_read_position,unread_count:value.unread_count}:null;
}
export function reportReceipt(value:unknown){
 return object(value)&&identifier(value.report_id)&&value.submitted===true?{report_id:value.report_id,submitted:true}:null;
}
export const reportReasons=["harassment","spam_scam","inappropriate_content","threatening_content","other"] as const;
