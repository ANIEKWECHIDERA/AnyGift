import { requireActive } from "@/features/auth/account";
import { WorkspaceShell } from "@/features/account/workspace-shell";
import { EventWizard } from "@/features/events/wizard";
export const metadata = { title: "Create a gift exchange" };
export default async function CreatePage() {
  const { profile } = await requireActive("/create");
  return <WorkspaceShell name={profile.full_name} active="events"><EventWizard timezone={profile.timezone}/></WorkspaceShell>;
}
