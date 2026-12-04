"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { validCode, validEmail, RESEND_SECONDS, returnPath, type ReturnPath } from "./validation";

class AuthRequestError extends Error {}

export function SignInForm({ next }: { next: ReturnPath }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [remaining, setRemaining] = useState(0);
  const until = useRef(0);
  const codeInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((until.current - Date.now()) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { if (stage === "code" && !busy) codeInput.current?.focus(); }, [stage, busy]);

  function cooldown() { until.current = Date.now() + RESEND_SECONDS * 1000; setRemaining(RESEND_SECONDS); }
  async function post(path: string, body: Record<string, string>) {
    const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 429) cooldown();
      throw new AuthRequestError(typeof result.error === "string" ? result.error : "Something went wrong. Please try again.");
    }
    return result;
  }
  async function send() {
    const normalized = email.trim().toLowerCase();
    setError(""); setNotice("");
    if (!validEmail(normalized)) { setError("Enter a valid email address."); emailInput.current?.focus(); return; }
    setBusy(true);
    try {
      await post("/auth/request-code", { email: normalized });
      setEmail(normalized); setCode(""); cooldown(); setStage("code");
      setNotice("If this address can receive a code, it will arrive shortly. Use the most recent code.");
      codeInput.current?.focus();
    } catch (err) { setError(err instanceof AuthRequestError ? err.message : "We couldn’t reach the sign-in service. Please try again."); }
    finally { setBusy(false); }
  }
  async function verify(event: FormEvent) {
    event.preventDefault(); setError(""); setNotice("");
    if (!validCode(code)) { setError("Enter the six-digit code from your email."); codeInput.current?.focus(); return; }
    setBusy(true);
    try {
      const result = await post("/auth/verify-code", { email, code, next });
      setCode("");
      // Full navigation avoids carrying any stale anonymous Router cache.
      window.location.assign(returnPath(result.destination));
    } catch (err) {
      setCode(""); setBusy(false); codeInput.current?.focus();
      setError(err instanceof AuthRequestError ? err.message : "We couldn’t reach the sign-in service. Please try again.");
    }
  }
  return <div className="auth-card">
    <p className="eyebrow text-primary">AnyGift · Make giving effortless.</p>
    <h1>{stage === "email" ? "Sign in" : "Check your email"}</h1>
    <p className="text-muted">{stage === "email" ? "Welcome to AnyGift. Sign in or create your account with an email code. No password needed." : "Enter the six-digit code sent to:"}</p>
    {stage === "code" && <p className="account-email">{email}</p>}
    <form method="post" action={stage === "email" ? "/auth/request-code" : "/auth/verify-code"} noValidate onSubmit={stage === "email" ? (event) => { event.preventDefault(); void send(); } : verify} aria-busy={busy}>
      {stage === "email" ? <div className="auth-field">
        <label htmlFor="auth-email">Email address</label>
        <input ref={emailInput} id="auth-email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy} aria-invalid={!!error} aria-describedby={error ? "auth-error" : undefined} />
      </div> : <div className="auth-field">
        <label htmlFor="auth-code">Verification code</label>
        <input ref={codeInput} id="auth-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ""))} required disabled={busy} aria-invalid={!!error} aria-describedby={`code-help${error ? " auth-error" : ""}`} />
        <p id="code-help" className="supporting text-muted">Codes expire after 10 minutes. Keep this page open while checking your email.</p>
      </div>}
      {error && <p id="auth-error" className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="button button-primary auth-submit" disabled={busy}>{busy ? "Please wait…" : stage === "email" ? "Continue with email" : "Verify and continue"}</button>
    </form>
    <p className="supporting text-muted" role="status">{notice}</p>
    {stage === "code" && <div className="auth-actions">
      <button type="button" className="button button-secondary" disabled={busy || remaining > 0} onClick={() => void send()}>{remaining > 0 ? `Resend code in ${remaining}s` : "Resend code"}</button>
      <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setCode(""); setError(""); setNotice(""); setStage("email"); requestAnimationFrame(() => emailInput.current?.focus()); }}>Change email</button>
    </div>}
    <p className="supporting text-muted">By continuing, you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy</Link> information.</p>
    <Link href="/" className="nav-link">Back to home</Link>
    <noscript><p>Email sign-in requires JavaScript. Public pages remain available.</p></noscript>
  </div>;
}
