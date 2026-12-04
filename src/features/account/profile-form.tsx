"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ProfileErrors } from "./validation";

type Profile = { full_name: string | null; timezone: string; preferred_locale: string };
export function ProfileForm({ profile, timezones }: { profile: Profile; timezones: string[] }) {
  const router = useRouter();
  const [name, setName] = useState(profile.full_name ?? "");
  const [timezone, setTimezone] = useState(profile.timezone);
  const [locale, setLocale] = useState("en");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<ProfileErrors>({});
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage(""); setErrors({}); setFailed(false);
    try {
      const response = await fetch("/api/account/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ full_name: name, timezone, preferred_locale: locale }), cache: "no-store" });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setErrors(result?.fields ?? {});
        setFailed(true); setMessage(response.status === 400 ? "Check the highlighted fields before saving." : "We couldn’t save your profile. Your changes haven’t been saved. Please try again.");
        return;
      }
      const result = await response.json();
      setName(result.profile.full_name ?? ""); setTimezone(result.profile.timezone);
      setMessage("Your profile has been saved."); router.refresh();
    } catch { setFailed(true); setMessage("We couldn’t reach the account service. Your changes haven’t been saved."); }
    finally { setBusy(false); }
  }
  return <form method="post" action="/api/account/profile" onSubmit={save} noValidate aria-busy={busy}>
    <noscript><p>Enable JavaScript to save changes. You can still view your profile, navigate and sign out.</p></noscript>
    <div className="auth-field"><label htmlFor="profile-name">Full name</label>
      <input id="profile-name" name="full_name" value={name} onChange={(event) => setName(event.target.value)} maxLength={400} autoComplete="name" disabled={busy} aria-invalid={!!errors.full_name} aria-describedby="name-help name-error" />
      <p id="name-help" className="supporting text-muted">Use up to 200 characters. International names are welcome. You can leave this blank for now.</p><p id="name-error" className="field-error">{errors.full_name}</p>
    </div>
    <div className="auth-field"><label htmlFor="profile-timezone">Timezone</label>
      <input id="profile-timezone" name="timezone" list="iana-timezones" value={timezone} onChange={(event) => setTimezone(event.target.value)} maxLength={100} disabled={busy} autoComplete="off" aria-invalid={!!errors.timezone} aria-describedby="timezone-help timezone-error" />
      <datalist id="iana-timezones">{timezones.map((value) => <option key={value} value={value} />)}</datalist>
      <p id="timezone-help" className="supporting text-muted">Type a city or choose its IANA identifier, such as Europe/London. Your saved timezone stays in use until you save a change.</p>
      <button className="button button-secondary timezone-suggestion" type="button" disabled={busy} onClick={() => { setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone); setMessage("Device timezone suggested. Save your profile to apply it."); setFailed(false); }}>Suggest device timezone</button>
      <p id="timezone-error" className="field-error">{errors.timezone}</p>
    </div>
    <div className="auth-field"><label htmlFor="profile-locale">Interface language</label>
      <select id="profile-locale" value={locale} onChange={(event) => setLocale(event.target.value)} disabled={busy} aria-describedby="locale-help locale-error"><option value="en">English</option></select>
      <p id="locale-help" className="supporting text-muted">Only English is supported at launch.{profile.preferred_locale !== "en" ? ` Your stored preference is ${profile.preferred_locale}; saving this form selects English.` : ""}</p><p id="locale-error" className="field-error">{errors.preferred_locale}</p>
    </div>
    <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Saving profile…" : "Save profile"}</button>
    {message && <p className="save-feedback" role={failed ? "alert" : "status"}>{message}</p>}
  </form>;
}
