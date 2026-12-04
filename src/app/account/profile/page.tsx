import { requireActive } from "@/features/auth/account";
import { WorkspaceShell } from "@/features/account/workspace-shell";
import { ProfileForm } from "@/features/account/profile-form";

export const metadata = { title: "My Profile" };
export default async function ProfilePage() {
  const { user, profile } = await requireActive("/account/profile");
  const timezones = [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone"), profile.timezone])];
  return <WorkspaceShell name={profile.full_name} active="profile">
    <p className="eyebrow text-primary">A little about you</p><h1>My Profile</h1>
    <p className="workspace-intro">Your basic account details, across all your gift exchanges. Event-specific gifting profiles come later.</p>
    <div className="workspace-card account-identity">
      <h2>Account identity</h2>
      <div className="auth-field"><label htmlFor="auth-identity-email">Authentication email</label><input id="auth-identity-email" type="email" readOnly value={user.email_confirmed_at ? user.email ?? "" : ""} aria-describedby="identity-help" /><p id="identity-help" className="supporting text-muted">{user.email_confirmed_at ? "Verified for sign-in. This is read-only and separate from notification contacts." : "No verified authentication email is available."}</p></div>
      <p className="supporting">Account status: <strong>Active</strong></p>
    </div>
    <div className="workspace-card"><h2>Personal details</h2><ProfileForm profile={profile} timezones={timezones} /></div>
  </WorkspaceShell>;
}
