"use client";

import { useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";
import { appearanceStorageKey, isAppearance, type Appearance } from "./theme";

function currentAppearance(): Appearance {
  const value = document.documentElement.dataset.appearance;
  return isAppearance(value) ? value : "system";
}

function applyAppearance(value: Appearance) {
  const root = document.documentElement;
  root.dataset.appearance = value;
  root.dataset.theme = value === "system"
    ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : value;
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const syncSystem = () => { applyAppearance(currentAppearance()); onChange(); };
  const syncStorage = (event: StorageEvent) => {
    if (event.key !== appearanceStorageKey && event.key !== null) return;
    applyAppearance(isAppearance(event.newValue) ? event.newValue : "system");
    onChange();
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

function setAppearance(value: Appearance) {
  try { localStorage.setItem(appearanceStorageKey, value); } catch {
    // The current tab still works if browser settings prevent storage access.
  }
  applyAppearance(value);
  window.dispatchEvent(new Event("appearancechange"));
}

export function AppearanceSelect() {
  const appearance = useSyncExternalStore(subscribe, currentAppearance, () => "system");
  return (
    <div className="appearance">
      <label htmlFor="appearance">Appearance</label>
      <div className="select-wrap">
        <select id="appearance" value={appearance} onChange={(event) => {
          if (isAppearance(event.target.value)) setAppearance(event.target.value);
        }}>
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
        <ChevronDown className="select-chevron" size={16} aria-hidden="true" />
      </div>
    </div>
  );
}
