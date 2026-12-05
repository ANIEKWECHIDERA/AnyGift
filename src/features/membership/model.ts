export type Rejoining = {id:string;version:number;status:string;expires_at:string;from_version:number;availability:string};
export type MembershipHistory = {round:number;display_name:string|null;membership_status:string;approval_status:string;accepted_at:string;approved_at:string|null;withdrawn_at:string|null;removed_at:string|null;recorded_at:string};
export type MemberManagement = {id:string;version:number;round:number;removed_at:string|null;removal_reason:string|null;history:(MembershipHistory&{removal_reason:string|null})[];rejoining:Rejoining|null};
export const terminalMembership=(status:string,approval:string)=>["withdrawn","removed"].includes(status)||(status==="accepted"&&approval==="rejected");
export const registeredMembership=(status:string,approval:string)=>status==="accepted"&&["approved","not_required"].includes(approval);
