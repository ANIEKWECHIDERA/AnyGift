"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { appearanceStorageKey, isAppearance, type Appearance } from "./theme";
import { applyAppearance } from "./store";

type AccountAppearance = { id: string; theme: Appearance } | null;
type Controller = { change: (value: Appearance) => void; saving: boolean; message: string; failed: boolean };
const Context = createContext<Controller | null>(null);

export function AppearanceProvider({ account, children }: { account: AccountAppearance; children: ReactNode }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const confirmed = useRef(account?.theme ?? "system");
  const pending = useRef(false);
  const accountId = account?.id;
  const accountTheme = account?.theme;
  useEffect(() => {
    if (accountTheme) {
      confirmed.current = accountTheme;
      document.documentElement.dataset.accountAppearance = accountTheme;
      applyAppearance(accountTheme, true);
    } else delete document.documentElement.dataset.accountAppearance;
  }, [accountId, accountTheme]);

  useEffect(() => {
    if (!accountId) return;
    const sync = async (event: StorageEvent) => {
      if ((event.key !== appearanceStorageKey && event.key !== null) || pending.current) return;
      try {
        const response = await fetch("/api/account/appearance", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok || !isAppearance(result.theme_preference)) return;
        if (result.owner !== accountId) { window.location.reload(); return; }
        confirmed.current = result.theme_preference;
        document.documentElement.dataset.accountAppearance = result.theme_preference;
        applyAppearance(result.theme_preference);
      } catch { /* Retain the last confirmed preference; no speculative write. */ }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [accountId]);

  async function change(value: Appearance) {
    if (pending.current) return;
    if (!accountId) { applyAppearance(value, true); return; }
    const previous = confirmed.current;
    applyAppearance(value);
    pending.current = true; setSaving(true); setMessage(""); setFailed(false);
    try {
      const response = await fetch("/api/account/appearance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme_preference: value }), cache: "no-store" });
      if (!response.ok) throw new Error("save failed");
      confirmed.current = value;
      document.documentElement.dataset.accountAppearance = value;
      const stored = applyAppearance(value, true);
      setMessage(stored ? "Appearance saved to your account." : "Appearance saved to your account. Browser storage is unavailable.");
    } catch {
      applyAppearance(previous, true);
      setFailed(true); setMessage("We couldn’t save your appearance. Your previous preference has been restored.");
    } finally { pending.current = false; setSaving(false); }
  }
  return <Context.Provider value={{ change, saving, message, failed }}>{children}</Context.Provider>;
}
export function useAppearanceController() {
  const value = useContext(Context);
  if (!value) throw new Error("AppearanceProvider is required.");
  return value;
}
