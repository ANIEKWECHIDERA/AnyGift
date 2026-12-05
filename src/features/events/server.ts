import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { EventSummary } from "./model";
import { uuid } from "./model";
import type { EventView, EventMember } from "./management-model";
import type { EventCard } from "./management-model";
import { requireActive } from "@/features/auth/account";
import { notFound } from "next/navigation";
export async function ownedEvents(id?: string) {
  const client = await createClient();
  const result = await client.rpc("owned_event_summaries", id ? { p_event_id: id } : {});
  if (result.error) throw new Error("Your events could not be loaded. Please try again shortly.");
  return result.data as unknown as EventSummary[];
}
export async function myEvents() {
  const client=await createClient();const result=await client.rpc("my_event_summaries");
  if(result.error)throw new Error("Your events could not be loaded. Please retry.");
  return result.data as unknown as EventCard[];
}
export async function eventViews(id?: string) {
  const client = await createClient();
  const result = await client.rpc("event_workspace",id ? {p_event_id:id} : {});
  if (result.error) throw new Error("Your events could not be loaded. Please try again shortly.");
  return result.data as unknown as EventView[];
}
export async function requireEventPage(id: string,section = "",ownerOnly = false) {
  const account = await requireActive(`/events/${id}${section ? `/${section}` : ""}`);
  if (!uuid(id)) notFound();
  const events = await eventViews();
  const event = events.find(value => value.id === id);
  if (!event || (ownerOnly && !event.viewer_is_organiser)) notFound();
  return { ...account,event,events };
}
export async function eventMembers(id: string) {
  const client = await createClient();
  const result = await client.rpc("event_members_safe",{p_event_id:id});
  if (result.error) throw new Error("This event’s people could not be loaded. Please try again shortly.");
  return result.data as unknown as EventMember[];
}
