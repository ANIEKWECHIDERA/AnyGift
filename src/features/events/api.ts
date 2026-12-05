import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { Temporal } from "@js-temporal/polyfill";
import { mutationClient } from "@/features/account/mutation";
import { privateResponse, readBody, sameOrigin } from "@/features/auth/http";
import { formFrom, newForm, uuid, validateForm, type EventConfig, type EventSummary } from "./model";
import { cancellationReason, eventFilters, filterEvents, type EventView, type EventFilter } from "./management-model";

function reply(data: unknown, carrier: NextResponse, status = 200) {
  const response = privateResponse(NextResponse.json(data, { status }));
  for (const cookie of carrier.cookies.getAll()) response.cookies.set(cookie);
  return response;
}
const fail = (carrier: NextResponse, status: number, code: string, message: string, fields?: unknown) => reply({ success: false, error: { code, message, ...(fields ? { fields } : {}) } }, carrier, status);
function dbFailure(carrier: NextResponse, code: string) {
  if (code === "P0002") return fail(carrier,404,"NOT_FOUND","Event unavailable.");
  if (code === "42501") return fail(carrier,403,"FORBIDDEN","Your account cannot perform this operation.");
  if (code === "40001") return fail(carrier,409,"VERSION_CONFLICT","A newer version has been saved. Reload the saved draft before making more changes.");
  if (code === "55000" || code === "23505") return fail(carrier,409,"LIFECYCLE_CONFLICT","This event has already changed. Reload its saved state.");
  if (["22023","23514","22001","22P02","23502"].includes(code)) return fail(carrier,400,"INVALID_INPUT","Check your event settings, amounts, dates and deadline before trying again.");
  return fail(carrier,503,"UNAVAILABLE","The event service is unavailable. Your changes have not been confirmed. Please retry.");
}
const nullable = new Set(["description","exchange_date","exchange_time","exchange_at","location","budget_min","budget_max","currency","registration_deadline","instructions"]);
function checkedConfig(body: unknown, current: EventSummary, published = false) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const base = validateForm({ ...newForm(), name: "New exchange" }).config!;
  for (const [key,value] of Object.entries(body)) {
    if (!Object.prototype.hasOwnProperty.call(base,key)) return null;
    if (value === null) { if (!nullable.has(key)) return null; continue; }
    const type = key === "participant_limit" ? "number" : ["organiser_participates","anonymous_chat_enabled","identity_reveal_enabled"].includes(key) ? "boolean" : "string";
    if (typeof value !== type || (key === "participant_limit" && !Number.isInteger(value))) return null;
  }
  try {
    const merged = { ...current, ...body } as EventSummary;
    const result = validateForm(formFrom(merged),published);
    if (!result.config) return { fields: result.errors };
    const config = result.config;
    // Canonical timestamps must agree with explicit local calendar intent.
    if ((merged.exchange_at === null) !== (config.exchange_at === null) || (merged.exchange_at && Temporal.Instant.compare(merged.exchange_at,config.exchange_at!) !== 0)) return null;
    if (merged.budget_type === "none" && (merged.budget_min !== null || merged.budget_max !== null || merged.currency !== null)) return null;
    if (merged.budget_type !== "range" && merged.budget_min !== null) return null;
    return { config };
  } catch { return null; }
}
export async function eventRequest(request: NextRequest, operation: "list" | "get" | "create" | "update" | "publish" | "settings" | "members" | "close" | "reopen" | "cancel", id?: string) {
  const carrier = privateResponse(NextResponse.json({}));
  try {
    const changing = !["list","get","members"].includes(operation);
    if (changing && !sameOrigin(request)) return fail(carrier,403,"ORIGIN_REJECTED","Use this website to make event changes.");
    const auth = await mutationClient(request,carrier);
    if (!auth.ok) return fail(carrier,auth.response.status,auth.response.status === 401 ? "UNAUTHENTICATED" : auth.response.status === 403 ? "FORBIDDEN" : "UNAVAILABLE", "Sign in with an active account to access your events.");
    if (id && !uuid(id)) return fail(carrier,404,"NOT_FOUND","Event unavailable.");
    const body = changing ? await readBody(request,16384) : null;
    if (changing && !body) return fail(carrier,400,"INVALID_INPUT","Submit a JSON event configuration of at most 16 KiB.");
    if (operation === "members") {
      const result = await auth.client.rpc("event_members_safe",{p_event_id:id!});
      if (result.error) return dbFailure(carrier,result.error.code);
      return reply({success:true,data:result.data},carrier);
    }
    if (["close","reopen","cancel"].includes(operation)) {
      if (!body || body.confirmed !== true || Object.keys(body).some(k => !["expected_version","confirmed",...(operation === "cancel" ? ["reason"] : [])].includes(k)) ||
        !Number.isInteger(body.expected_version) || Number(body.expected_version)<1 || Number(body.expected_version)>2147483647) return fail(carrier,400,"INVALID_INPUT","Confirm this action and provide the saved event version.");
      const reason = cancellationReason(body.reason);
      if (reason === undefined) return fail(carrier,400,"INVALID_INPUT","Use a cancellation reason of up to 1,000 characters without control characters.");
      const result = await auth.client.rpc("manage_event_registration",{p_event_id:id!,p_expected_version:Number(body.expected_version),p_action:operation,...(reason === null ? {} : {p_reason:reason})});
      if (result.error) return dbFailure(carrier,result.error.code);
      return reply({success:true,data:result.data},carrier);
    }
    if (operation === "create") {
      if (!body || Object.keys(body).length !== 1 || !uuid(body.creation_key)) return fail(carrier,400,"INVALID_INPUT","A valid creation request identifier is required.");
      // Constant initial payload makes the persisted key safe after a lost response.
      const result = await auth.client.rpc("create_draft_event",{ p_creation_key: body.creation_key, p_config: {} });
      if (result.error) return dbFailure(carrier,result.error.code);
      return reply({ success: true, data: result.data[0] },carrier,201);
    }
    if (operation === "publish") {
      if (!body || Object.keys(body).some(k => k !== "expected_version") || !Number.isSafeInteger(body.expected_version) || (Number(body.expected_version) < 1 || Number(body.expected_version) > 2147483647)) return fail(carrier,400,"INVALID_INPUT","A saved event version is required.");
      const result = await auth.client.rpc("publish_draft_event",{ p_event_id: id!, p_expected_version: Number(body.expected_version) });
      if (result.error) return dbFailure(carrier,result.error.code);
      return reply({ success: true, data: result.data },carrier);
    }
    if (operation === "list" || operation === "get") {
      const read = await auth.client.rpc("event_workspace",id ? {p_event_id:id} : {});
      if (read.error) return dbFailure(carrier,read.error.code);
      const events = read.data as unknown as EventView[];
      if (operation === "get") return events[0] ? reply({success:true,data:events[0]},carrier) : fail(carrier,404,"NOT_FOUND","Event unavailable.");
      const filter = request.nextUrl.searchParams.get("filter") || "all";
      if (!eventFilters.includes(filter as EventFilter)) return fail(carrier,400,"INVALID_INPUT","Choose a valid event filter.");
      return reply({success:true,data:filterEvents(events,filter as EventFilter)},carrier);
    }
    const read = await auth.client.rpc("owned_event_summaries",{ p_event_id:id! });
    if (read.error) return dbFailure(carrier,read.error.code);
    const events = read.data as unknown as EventSummary[];
    if (!events[0]) return fail(carrier,404,"NOT_FOUND","Event unavailable.");
    if (!body || Object.keys(body).some(k => !["expected_version","config"].includes(k)) || !Number.isSafeInteger(body.expected_version) || (Number(body.expected_version) < 1 || Number(body.expected_version) > 2147483647)) return fail(carrier,400,"INVALID_INPUT","A saved version and configuration are required.");
    if (events[0].version !== body.expected_version) return dbFailure(carrier,"40001");
    const validation = checkedConfig(body.config,events[0],operation === "settings");
    if (!validation || !validation.config) return fail(carrier,400,"INVALID_INPUT","Check the highlighted event settings.",validation?.fields);
    const result = await auth.client.rpc(operation === "settings" ? "update_published_event" : "update_draft_event",{ p_event_id:id!, p_expected_version:Number(body.expected_version), p_patch:validation.config as EventConfig });
    if (result.error) return dbFailure(carrier,result.error.code);
    return reply({ success:true, data:result.data },carrier);
  } catch { return fail(carrier,503,"UNAVAILABLE","The event service is unavailable. Your changes have not been confirmed. Please retry."); }
}
