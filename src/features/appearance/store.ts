"use client";
import { appearanceStorageKey, isAppearance, type Appearance } from "./theme";

export function currentAppearance(): Appearance {
  const value = document.documentElement.dataset.appearance;
  return isAppearance(value) ? value : "system";
}
export function applyAppearance(value: Appearance, persist = false) {
  const root = document.documentElement;
  root.dataset.appearance = value;
  root.dataset.theme = value === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : value;
  let stored = true;
  if (persist) { try { localStorage.setItem(appearanceStorageKey, value); } catch { stored = false; } }
  window.dispatchEvent(new Event("appearancechange"));
  return stored;
}
export function subscribeAppearance(onChange: () => void) {
  const media = matchMedia("(prefers-color-scheme: dark)");
  const syncSystem = () => applyAppearance(currentAppearance());
  const syncStorage = (event: StorageEvent) => {
    if (event.key !== appearanceStorageKey && event.key !== null) return;
    if (!document.documentElement.dataset.accountAppearance) applyAppearance(isAppearance(event.newValue) ? event.newValue : "system");
  };
  media.addEventListener("change", syncSystem);
  window.addEventListener("storage", syncStorage);
  window.addEventListener("appearancechange", onChange);
  return () => {
    media.removeEventListener("change", syncSystem);
    window.removeEventListener("storage", syncStorage);
    window.removeEventListener("appearancechange", onChange);
  };
}
