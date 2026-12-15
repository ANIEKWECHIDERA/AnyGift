export type AdministrativeMapping={event_id:string;draw_version:number;disclosed_at:string;assignments:{row:number;recipient_row:number;giver_display_name:string|null;recipient_display_name:string|null}[]};
export function administrativeMapping(value:unknown):AdministrativeMapping|null{
 if(!value||typeof value!=="object")return null;const v=value as Record<string,unknown>;
 if(typeof v.event_id!=="string"||!Number.isInteger(v.draw_version)||Number(v.draw_version)<1||typeof v.disclosed_at!=="string"||!Number.isFinite(Date.parse(v.disclosed_at))||!Array.isArray(v.assignments)||v.assignments.length<3||v.assignments.length>50)return null;
 const rows:AdministrativeMapping["assignments"]=[],recipients=new Set<number>();
 for(const [i,item] of v.assignments.entries()){
  if(!item||typeof item!=="object"||item.row!==i+1||!Number.isInteger(item.recipient_row)||item.recipient_row<1||item.recipient_row>v.assignments.length||recipients.has(item.recipient_row)||![item.giver_display_name,item.recipient_display_name].every(name=>name===null||typeof name==="string"&&[...name].length<=200))return null;
  recipients.add(item.recipient_row);rows.push({row:item.row,recipient_row:item.recipient_row,giver_display_name:item.giver_display_name,recipient_display_name:item.recipient_display_name});
 }
 return {event_id:v.event_id,draw_version:Number(v.draw_version),disclosed_at:v.disclosed_at,assignments:rows};
}
