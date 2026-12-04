import Link from "next/link";
import { requireActive } from "@/features/auth/account";
import { SignOut } from "@/features/auth/sign-out";
export const metadata = { title: "Your workspace" };
export default async function Dashboard() {
  const { user, profile } = await requireActive("/dashboard");
  return <section className="auth-section page-width"><div className="auth-card">
    <p className="eyebrow text-primary">AnyGift · Your workspace</p><h1>You’re signed in</h1>
    <p className="account-email">{profile.full_name || user.email}</p>
    <p className="text-muted">Welcome to AnyGift. Event management and your gift exchanges are coming in a future update.</p>
    <div className="auth-actions"><Link href="/create" className="button button-primary">Create a gift exchange</Link><SignOut /></div>
  </div></section>;
}
