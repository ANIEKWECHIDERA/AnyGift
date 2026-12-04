import { Temporal } from "@js-temporal/polyfill";

export const currencies = ["NGN", "USD", "GBP", "EUR"] as const;
export const steps = ["Event details", "Gift budget", "Participation", "Event preferences", "Review and publish"];
export type Choice = "" | "earlier" | "later";
export type EventConfig = {
  name: string; description: string | null; theme: "classic" | "christmas";
  exchange_date: string | null; exchange_time: string | null; exchange_at: string | null;
  timezone: string; exchange_type: "physical" | "virtual"; location: string | null;
  budget_type: "fixed" | "range" | "maximum" | "none"; budget_min: string | null; budget_max: string | null; currency: string | null;
  registration_mode: "open" | "approval_required"; participant_limit: number; organiser_participates: boolean;
  registration_deadline: string | null; anonymous_chat_enabled: boolean; identity_reveal_enabled: boolean; instructions: string | null;
};
export type EventSummary = EventConfig & {
  id: string; status: string; version: number; created_at: string; updated_at: string; published_at: string | null;
};
export type DraftForm = {
  name: string; description: string; theme: EventConfig["theme"]; exchange_date: string; exchange_time: string;
  exchange_choice: Choice; timezone: string; exchange_type: EventConfig["exchange_type"]; location: string;
  budget_type: EventConfig["budget_type"]; budget_min: string; budget_max: string; currency: string;
  registration_mode: EventConfig["registration_mode"]; participant_limit: string; organiser_participates: boolean;
  deadline_local: string; deadline_choice: Choice; anonymous_chat_enabled: boolean; identity_reveal_enabled: boolean; instructions: string;
};
export type Errors = Partial<Record<keyof DraftForm, string>>;
export const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export function validZone(value: string) {
  if (!/^(UTC|[A-Za-z_]+\/[A-Za-z0-9_+./-]+)$/.test(value) || value.length > 100) return false;
  try { Temporal.Now.zonedDateTimeISO(value); return true; } catch { return false; }
}
export function wallInstant(date: string, time: string, zone: string, choice: Choice): string {
  const plain = Temporal.PlainDateTime.from(`${date}T${time}`, { overflow: "reject" });
  const early = plain.toZonedDateTime(zone, { disambiguation: "earlier" });
  const late = plain.toZonedDateTime(zone, { disambiguation: "later" });
  if (!early.toPlainDateTime().equals(plain) || !late.toPlainDateTime().equals(plain)) throw new Error("This local time does not exist because the clocks move forward. Choose another time.");
  if (early.epochNanoseconds !== late.epochNanoseconds && !choice) throw new Error("This time occurs twice when the clocks move back. Choose the first or second occurrence.");
  return (choice === "later" ? late : early).toInstant().toString();
}
function choiceFor(instant: string | null, zone: string): Choice {
  if (!instant) return "";
  const z = Temporal.Instant.from(instant).toZonedDateTimeISO(zone);
  return z.toPlainDateTime().toZonedDateTime(zone, { disambiguation: "earlier" }).epochNanoseconds === z.epochNanoseconds ? "earlier" : "later";
}
export function newForm(timezone = "UTC"): DraftForm {
  return { name: "", description: "", theme: "classic", exchange_date: "", exchange_time: "", exchange_choice: "", timezone,
    exchange_type: "physical", location: "", budget_type: "none", budget_min: "", budget_max: "", currency: "NGN",
    registration_mode: "open", participant_limit: "50", organiser_participates: false, deadline_local: "", deadline_choice: "",
    anonymous_chat_enabled: true, identity_reveal_enabled: false, instructions: "" };
}
export function formFrom(event: Partial<EventConfig>, timezone = "UTC"): DraftForm {
  const zone = event.timezone || timezone;
  return { ...newForm(zone), name: event.name || "", description: event.description || "", theme: event.theme || "classic",
    exchange_date: event.exchange_date || "", exchange_time: event.exchange_time || "", exchange_choice: choiceFor(event.exchange_at || null, zone),
    exchange_type: event.exchange_type || "physical", location: event.location || "", budget_type: event.budget_type || "none",
    budget_min: event.budget_min || "", budget_max: event.budget_max || "", currency: event.currency || "NGN",
    registration_mode: event.registration_mode || "open", participant_limit: String(event.participant_limit ?? 50),
    organiser_participates: event.organiser_participates ?? false,
    deadline_local: event.registration_deadline ? Temporal.Instant.from(event.registration_deadline).toZonedDateTimeISO(zone).toPlainDateTime().toString({ smallestUnit: "second" }) : "",
    deadline_choice: choiceFor(event.registration_deadline || null, zone), anonymous_chat_enabled: event.anonymous_chat_enabled ?? true,
    identity_reveal_enabled: event.identity_reveal_enabled ?? false, instructions: event.instructions || "" };
}
export function cents(value: string): bigint | null {
  if (!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}
export function decimal(value: string) { const [whole, fraction = ""] = value.split("."); return `${whole}.${fraction.padEnd(2, "0")}`; }
const optional = (value: string) => value.trim() || null;
export function validateForm(form: DraftForm, publish = false): { config?: EventConfig; errors: Errors } {
  const errors: Errors = {};
  const name = form.name.trim();
  if ([...name].length < 3 || [...name].length > 100 || /[\u0000-\u001f\u007f-\u009f]/.test(name)) errors.name = "Use 3–100 characters without control characters.";
  for (const [field, max] of [["description",1000],["location",500],["instructions",2000]] as const) if ([...form[field]].length > max || form[field].includes("\u0000")) errors[field] = `Use up to ${max} characters.`;
  if (!["classic", "christmas"].includes(form.theme)) errors.theme = "Choose Classic or Christmas.";
  if (!["physical", "virtual"].includes(form.exchange_type)) errors.exchange_type = "Choose physical or virtual.";
  if (!validZone(form.timezone)) errors.timezone = "Enter a valid IANA timezone, such as Africa/Lagos or Europe/London.";
  let exchange: string | null = null, deadline: string | null = null;
  if (form.exchange_date) {
    try { if (!/^\d{4}-\d{2}-\d{2}$/.test(form.exchange_date)) throw new Error(); Temporal.PlainDate.from(form.exchange_date, { overflow: "reject" }); } catch { errors.exchange_date = "Choose a valid calendar date."; }
  }
  if (form.exchange_time && !form.exchange_date) errors.exchange_time = "Choose a date before adding a time.";
  if (form.exchange_time && form.exchange_date && !errors.exchange_date && !errors.timezone) {
    try { exchange = wallInstant(form.exchange_date, form.exchange_time, form.timezone, form.exchange_choice); } catch (e) { errors.exchange_time = e instanceof Error ? e.message : "Choose a valid time."; }
  }
  if (form.deadline_local && !errors.timezone) {
    try { const [date, time] = form.deadline_local.split("T"); deadline = wallInstant(date, time, form.timezone, form.deadline_choice); } catch (e) { errors.deadline_local = e instanceof Error ? e.message : "Choose a valid deadline."; }
  }
  if (deadline && exchange && Temporal.Instant.compare(deadline, exchange) > 0) errors.deadline_local = "Registration must end on or before the exchange.";
  if (deadline && form.exchange_date && !errors.exchange_date && Temporal.PlainDate.compare(Temporal.Instant.from(deadline).toZonedDateTimeISO(form.timezone).toPlainDate(), form.exchange_date) > 0) errors.deadline_local = "Registration must end on or before the exchange date.";
  if (publish) {
    if (deadline && Temporal.Instant.compare(deadline, Temporal.Now.instant()) <= 0) errors.deadline_local = "Choose a future registration deadline or leave it blank.";
    if (exchange && Temporal.Instant.compare(exchange, Temporal.Now.instant()) <= 0) errors.exchange_date = "Choose a future exchange time or leave it blank.";
    if (form.exchange_date && !exchange && !errors.exchange_date && !errors.timezone && Temporal.PlainDate.compare(form.exchange_date, Temporal.Now.plainDateISO(form.timezone)) < 0) errors.exchange_date = "Choose today or a future exchange date, or leave it blank.";
  }
  if (!["none", "fixed", "range", "maximum"].includes(form.budget_type)) errors.budget_type = "Choose a budget type.";
  if (form.budget_type !== "none") {
    if (!currencies.includes(form.currency as typeof currencies[number])) errors.currency = "Choose NGN, USD, GBP or EUR.";
    const max = cents(form.budget_max), min = cents(form.budget_min);
    if (max === null || max <= BigInt(0)) errors.budget_max = "Enter a positive amount up to 999999999999.99, with at most two decimal places.";
    if (form.budget_type === "range") {
      if (min === null) errors.budget_min = "Enter a non-negative minimum with at most two decimal places.";
      else if (max !== null && min > max) errors.budget_min = "Minimum cannot exceed maximum.";
    }
  }
  if (!/^[0-9]+$/.test(form.participant_limit) || Number(form.participant_limit) < 3 || Number(form.participant_limit) > 50) errors.participant_limit = "Choose a capacity from 3 to 50.";
  if (!["open", "approval_required"].includes(form.registration_mode)) errors.registration_mode = "Choose a registration method.";
  if (Object.keys(errors).length) return { errors };
  return { errors, config: { name, description: optional(form.description), theme: form.theme, exchange_date: form.exchange_date || null,
    exchange_time: form.exchange_time || null, exchange_at: exchange, timezone: Temporal.Now.zonedDateTimeISO(form.timezone).timeZoneId, exchange_type: form.exchange_type, location: optional(form.location),
    budget_type: form.budget_type, budget_min: form.budget_type === "range" ? decimal(form.budget_min) : null,
    budget_max: form.budget_type !== "none" ? decimal(form.budget_max) : null, currency: form.budget_type !== "none" ? form.currency : null,
    registration_mode: form.registration_mode, participant_limit: Number(form.participant_limit), organiser_participates: form.organiser_participates,
    registration_deadline: deadline, anonymous_chat_enabled: form.anonymous_chat_enabled, identity_reveal_enabled: form.identity_reveal_enabled, instructions: optional(form.instructions) } };
}
export const stepFields: (keyof DraftForm)[][] = [
  ["name","description","theme","exchange_date","exchange_time","timezone","exchange_type","location"],
  ["budget_type","budget_min","budget_max","currency"],
  ["participant_limit","organiser_participates","registration_mode","deadline_local"],
  ["anonymous_chat_enabled","identity_reveal_enabled","instructions"],
];
export function money(value: string, currency: string) { const [whole, fraction = "00"] = value.split("."); return `${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${fraction.padEnd(2,"0")}`; }
export function budgetText(config: Pick<EventConfig, "budget_type" | "budget_min" | "budget_max" | "currency">) {
  if (config.budget_type === "none") return "No set budget";
  const max = config.budget_max ? money(config.budget_max, config.currency || "NGN") : "an amount";
  return config.budget_type === "fixed" ? `${max} per gift` : config.budget_type === "maximum" ? `Up to ${max} per gift` : `${config.budget_min ? money(config.budget_min, config.currency || "NGN") : "a minimum"} – ${max} per gift`;
}
export function exchangeText(event: Partial<EventConfig>) {
  if (!event.exchange_date) return "Date and time not set";
  return `${event.exchange_date}${event.exchange_time ? ` at ${event.exchange_time}` : " · Time not set"} (${event.timezone})${event.exchange_at ? ` · ${Temporal.Instant.from(event.exchange_at).toZonedDateTimeISO(event.timezone || "UTC").offset}` : ""}`;
}
export function deadlineText(instant: string | null, zone: string) { return instant ? `${Temporal.Instant.from(instant).toZonedDateTimeISO(zone).toPlainDateTime().toString()} (${zone}, ${Temporal.Instant.from(instant).toZonedDateTimeISO(zone).offset})` : "No deadline set"; }
