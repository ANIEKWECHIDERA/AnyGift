export type GiftingState="not_started"|"incomplete"|"complete"|"confirmation_required";
export type ReadinessMember={member_id:string;display_name:string|null;is_organiser:boolean;name_valid:boolean;gifting_state:GiftingState;account_eligible:boolean;state:GiftingState|"account_issue";preliminarily_eligible:boolean};
export type Readiness={event_id:string;event_version:number;event_status:string;measured_at:string;readiness_available:boolean;registration_availability:string;participant_limit:number;occupied_places:number;registered_count:number;eligible_account_count:number;eligible_count:number;account_issue_count:number;gifting_counts:Record<GiftingState,number>;pending_request_count:number;organiser_consistent:boolean;capacity_valid:boolean;preliminary_ready:boolean;blockers:string[];matching_feasibility:"not_evaluated";participants:ReadinessMember[]};
export const readinessLabels:Record<ReadinessMember["state"],string>={not_started:"Not started",incomplete:"Incomplete",complete:"Gifting profile confirmed",confirmation_required:"Confirmation required",account_issue:"Account eligibility issue"};
export const readinessChecks=[
 {codes:["LIFECYCLE_UNAVAILABLE"],label:"Published pre-draw lifecycle"},
 {codes:["MINIMUM_PARTICIPANTS"],label:"At least three registered gift participants"},
 {codes:["INVALID_CAPACITY","CAPACITY_EXCEEDED","ROSTER_INCONSISTENT"],label:"Roster agrees with capacity (3–50 maximum)"},
 {codes:["ORGANISER_INCONSISTENT"],label:"Organiser participation is consistent"},
 {codes:["DISPLAY_NAME_REQUIRED"],label:"Every gift participant has a meaningful event display name"},
 {codes:["ACCOUNT_ELIGIBILITY"],label:"Every registered account is active and appropriately verified"},
 {codes:["GIFTING_NOT_STARTED","GIFTING_INCOMPLETE","CONFIRMATION_REQUIRED"],label:"Every gifting profile is valid and confirmed for this participation period"},
 {codes:["PENDING_APPLICATIONS"],label:"No unresolved pending registration applications"},
] as const;
export function readinessProgress(data:Pick<Readiness,"registered_count"|"eligible_count">){return data.registered_count>0?Math.round(data.eligible_count/data.registered_count*100):0;}
export function readinessMembers(data:Readiness,filter:"all"|"complete"|"outstanding"){return data.participants.filter(m=>filter==="all"||(filter==="complete"?m.preliminarily_eligible:!m.preliminarily_eligible));}
export function readinessMembershipLabel(member:{is_participant:boolean;membership_status:string;approval_status:string},snapshot:Readiness|null,id:string){
 if(!member.is_participant)return "Not applicable: organising only";
 if(member.membership_status!=="accepted"||!["approved","not_required"].includes(member.approval_status))return "Not an active registered gift participant";
 if(!snapshot)return "Gifting status could not be loaded";
 if(!snapshot.readiness_available)return "Readiness unavailable in this lifecycle";
 const row=snapshot.participants.find(value=>value.member_id===id);return row?readinessLabels[row.state]:"Not in the readiness snapshot; refresh to check";
}
