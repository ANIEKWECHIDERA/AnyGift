import { requireActive } from "@/features/auth/account";
import { SignOut } from "@/features/auth/sign-out";
import { WorkspaceShell } from "@/features/account/workspace-shell";
import { AppearanceSelect } from "@/features/appearance/appearance-select";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Account Settings" };
export default async function SettingsPage() {
  const { profile } = await requireActive("/account/settings");
  const client = await createClient();
  // RLS permits only the caller's own contact row. No ordinary writes exist.
  const { data: contacts, error } = await client.from("contact_preferences").select("preferred_channel, notification_email, whatsapp_number, email_verified_at, whatsapp_verified_at, email_consent_at, whatsapp_consent_at").maybeSingle();
  return <WorkspaceShell name={profile.full_name} active="settings">
    <p className="eyebrow text-primary">Your preferences, your way</p><h1>Account Settings</h1>
    <p className="workspace-intro">Choose how AnyGift looks and review your account preferences.</p>
    <section className="workspace-card" aria-labelledby="appearance-heading"><h2 id="appearance-heading">Appearance</h2><p className="text-muted">Your account preference follows you when you sign in. Following your device responds to its light or dark setting.</p><AppearanceSelect label="Account appearance" initial={profile.theme_preference} accountOptions /></section>
    <section className="workspace-card" aria-labelledby="notifications-heading"><h2 id="notifications-heading">Notifications</h2>
      <p className="text-muted">Read-only for now. Your authentication email is used for sign-in; notification contacts, verification and consent are separate.</p>
      {error || !contacts ? <p role="alert">We couldn’t load notification preferences. Please refresh to try again.</p> : <>
        <dl className="settings-details"><div><dt>Preferred channel</dt><dd>{({ in_app: "In-app", email: "Email", whatsapp: "WhatsApp" })[contacts.preferred_channel]} <span className="text-muted">({contacts.preferred_channel})</span></dd></div></dl>
        <div className="notification-grid">{[
          { label: "Email notifications", configured: contacts.notification_email, verified: contacts.email_verified_at, consent: contacts.email_consent_at },
          { label: "WhatsApp notifications", configured: contacts.whatsapp_number, verified: contacts.whatsapp_verified_at, consent: contacts.whatsapp_consent_at },
        ].map((channel) => <div className="notification-status" key={channel.label}><h3>{channel.label}</h3><dl className="settings-details"><div><dt>Contact</dt><dd>{channel.configured ? "Configured" : "Not configured"}</dd></div><div><dt>Verification</dt><dd>{channel.verified ? "Verified" : "Not verified"}</dd></div><div><dt>Consent</dt><dd>{channel.consent ? "Recorded" : "Not provided"}</dd></div></dl><p className="supporting text-muted">Configuration and delivery are unavailable until the protected contact workflows are implemented.</p></div>)}</div>
        <p className="supporting text-muted">An in-app preference does not mean a notification feed is available yet.</p>
      </>}
    </section>
    <section className="workspace-card" aria-labelledby="security-heading"><h2 id="security-heading">Account and security</h2><dl className="settings-details"><div><dt>Authentication method</dt><dd>Email verification code</dd></div><div><dt>Account status</dt><dd>Active</dd></div></dl><p className="text-muted">Sign out of this session. Your profile and other sessions are preserved.</p><SignOut /></section>
  </WorkspaceShell>;
}
