import type { EventSummary } from "../events/model";
import type {Rejoining,MembershipHistory} from "../membership/model";
export type Registration = {
  event: Pick<EventSummary,"id"|"name"|"status"|"theme"|"description"|"exchange_date"|"exchange_time"|"exchange_at"|"timezone"|"budget_type"|"budget_min"|"budget_max"|"currency"|"registration_mode"|"registration_deadline"> & Partial<EventSummary>;
  event_version:number; is_organiser:boolean;
  membership:{id:string;display_name:string|null;membership_status:string;approval_status:string;is_participant:boolean;version:number;withdrawn_at:string|null;round?:number};
  request:{id:string;status:string;requested_at:string;reviewed_at:string|null;version:number;resolution_source:string|null;registration_round?:number;is_current?:boolean}|null;
  history?:MembershipHistory[];rejoining?:Rejoining|null;
};
export type JoinContext = {state:string;individual?:boolean;event?:Omit<Registration["event"],"id"|"status">;event_version?:number;registration?:Registration;event_id?:string};
export type JoinRequest = {id:string;event_id:string;member_id:string;display_name:string;membership_status:string;approval_status:string;status:string;requested_at:string;reviewed_at:string|null;internal_note:string|null;resolution_source:string|null;version:number;source:string;registration_round?:number;is_current?:boolean};
export function participantName(value: unknown) {
  if(typeof value!=="string")return null;
  const name=value.trim();return [...name].length>=1 && [...name].length<=200 && !/[\x00-\x1f\x7f-\x9f]/.test(name) ? name : null;
}
export function registrationLabel(registration:Registration) {
  const m=registration.membership;
  return m.membership_status==="withdrawn" ? "Withdrawn" : m.membership_status==="removed" ? "Removed" : m.approval_status==="rejected" ? "Request rejected" : m.approval_status==="pending" ? "Pending approval" : "Registered";
}
