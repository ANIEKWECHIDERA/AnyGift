export type PersonalAssignment={event_id:string;member_id:string;participation_epoch:string;state:"waiting"|"ready"|"revealed"|"unavailable";draw_context:string|null;draw_version:number|null;revealed_at:string|null;recipient_display_name?:string|null};
export function personalAssignment(value:unknown):PersonalAssignment|null{
 if(!value||typeof value!=="object")return null;const r=value as PersonalAssignment;
 if(!["waiting","ready","revealed","unavailable"].includes(r.state)||typeof r.member_id!=="string"||typeof r.participation_epoch!=="string")return null;
 return {event_id:r.event_id,member_id:r.member_id,participation_epoch:r.participation_epoch,state:r.state,draw_context:r.draw_context,draw_version:r.draw_version,revealed_at:r.revealed_at,...r.state==="revealed"&&Object.hasOwn(r,"recipient_display_name")?{recipient_display_name:r.recipient_display_name}:{}};
}
