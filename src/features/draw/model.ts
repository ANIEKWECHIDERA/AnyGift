export type DrawReceipt={event_id:string;request_id:string;draw_version:number;event_version:number;participant_count:number;assignment_count:number;completed_at:string;registration_permanently_locked:true;status:"draw_completed"};
export function drawReceipt(value:unknown):DrawReceipt|null{
 if(!value||typeof value!=="object")return null;const r=value as DrawReceipt;
 if(r.status!=="draw_completed"||r.registration_permanently_locked!==true||!Number.isInteger(r.participant_count)||r.participant_count<3||r.participant_count>50||r.assignment_count!==r.participant_count||r.draw_version!==1||!r.event_id||!r.request_id||!r.completed_at)return null;
 // Explicit safe projection, including on successful recovery.
 return {event_id:r.event_id,request_id:r.request_id,draw_version:r.draw_version,event_version:r.event_version,participant_count:r.participant_count,assignment_count:r.assignment_count,completed_at:r.completed_at,registration_permanently_locked:true,status:"draw_completed"};
}
