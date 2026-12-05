import type { EventSummary } from "./model";
export type EventView = EventSummary & {
  viewer_is_organiser: boolean; viewer_is_participant: boolean;
  occupied_places: number; available_places: number; server_now: string;
  registration_availability: "available" | "not_open" | "deadline_passed" | "full";
  cancelled_at: string | null; cancellation_reason?: string | null;
};
export type EventMember = { id: string; display_name: string | null; is_organiser: boolean; is_participant: boolean;
  membership_status: string; approval_status: string; joined_at: string; accepted_at: string };
export type EventFilter = "all" | "organising" | "participating" | "drafts";
export const eventFilters: EventFilter[] = ["all","organising","participating","drafts"];
export function filterEvents(events: EventView[],filter: EventFilter) {
  return events.filter(event => filter === "all" || (filter === "organising" && event.viewer_is_organiser) ||
    (filter === "participating" && event.viewer_is_participant) || (filter === "drafts" && event.viewer_is_organiser && event.status === "draft"));
}
export function roleText(event: EventView) { return event.viewer_is_organiser ? event.viewer_is_participant ? "Organiser & participant" : "Organiser" : "Participant"; }
export function availabilityText(event: EventView) {
  if (event.status === "cancelled") return "This event is cancelled. Its shared records are preserved and settings are read-only.";
  if (event.status === "draft") return "Resume your draft to finish planning and publish when you’re ready.";
  if (event.registration_availability === "deadline_passed") return "Registration is no longer available: the deadline has passed. The stored status remains open. Close registration, or correct or remove the deadline in More.";
  if (event.registration_availability === "full") return "All participant places are occupied. Registration is currently unavailable.";
  if (event.registration_availability === "available") return "Registration is open with available places. Invitations and participant registration will be added in a later milestone.";
  if (event.status === "registration_closed") return "Registration is closed. You can reopen it before a draw if the event dates and deadline are still valid. Closing registration does not start a draw.";
  return "This lifecycle state is read-only in this milestone. Draw and post-draw management are not available yet.";
}
export function cancellationReason(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if ([...trimmed].length > 1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(trimmed)) return undefined;
  return trimmed || null;
}
