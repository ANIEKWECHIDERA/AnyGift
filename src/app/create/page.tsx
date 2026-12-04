import { PlaceholderPage } from "@/components/placeholder-page";
import { requireActive } from "@/features/auth/account";
export const metadata = { title: "Create a gift exchange — Coming soon" };
export default async function CreatePage() {
  await requireActive("/create");
  return <PlaceholderPage title="Create a gift exchange" description="Your next thoughtful tradition starts here." detail="Event creation is coming in a future update. This preview cannot create events, invite people or draw names." />;
}
