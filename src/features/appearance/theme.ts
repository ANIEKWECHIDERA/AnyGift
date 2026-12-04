export type Appearance = "system" | "light" | "dark";
export const appearanceStorageKey = "anygift-appearance";

export function isAppearance(value: unknown): value is Appearance {
  return value === "system" || value === "light" || value === "dark";
}

// Static bootstrap reads a trusted account-theme attribute or browser preference.
// CSS supplies the no-JavaScript system default; no credentials enter the script.
export const themeInitScript = `(() => {
  let preference = "system";
  const account = document.documentElement.dataset.accountAppearance;
  if (account === "system" || account === "light" || account === "dark") {
    preference = account;
    try { localStorage.setItem("${appearanceStorageKey}", preference); } catch {}
  } else try {
    const saved = localStorage.getItem("${appearanceStorageKey}");
    if (saved === "light" || saved === "dark") preference = saved;
  } catch {}
  const root = document.documentElement;
  root.dataset.appearance = preference;
  root.dataset.theme = preference === "system"
    ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : preference;
})();`;
