export type Appearance = "system" | "light" | "dark";
export const appearanceStorageKey = "anygift-appearance";

export function isAppearance(value: unknown): value is Appearance {
  return value === "system" || value === "light" || value === "dark";
}

// Static bootstrap: no request data or credentials. CSS supplies a no-JS default.
export const themeInitScript = `(() => {
  let preference = "system";
  try {
    const saved = localStorage.getItem("${appearanceStorageKey}");
    if (saved === "light" || saved === "dark") preference = saved;
  } catch {}
  const root = document.documentElement;
  root.dataset.appearance = preference;
  root.dataset.theme = preference === "system"
    ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : preference;
})();`;
