import { notFound, redirect } from "next/navigation";
import { requireActive } from "@/features/auth/account";
import { WorkspaceShell } from "@/features/account/workspace-shell";
import { EventWizard } from "@/features/events/wizard";
import { ownedEvents } from "@/features/events/server";
import { uuid } from "@/features/events/model";
export const metadata = { title: "Resume gift exchange" };
export default async function ResumePage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { profile } = await requireActive(`/create/${eventId}`);
  if (!uuid(eventId)) notFound();
  const [event] = await ownedEvents(eventId);
  if (!event) notFound();
  if (event.status !== "draft") redirect(`/events/${eventId}`);
  return <WorkspaceShell name={profile.full_name} active="events"><EventWizard key={event.id} initial={event} timezone={profile.timezone}/></WorkspaceShell>;
}
