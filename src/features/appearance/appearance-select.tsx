"use client";
import { useId, useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";
import { isAppearance, type Appearance } from "./theme";
import { currentAppearance, subscribeAppearance } from "./store";
import { useAppearanceController } from "./appearance-provider";

export function AppearanceSelect({ label = "Appearance", initial = "system", accountOptions = false }: { label?: string; initial?: Appearance; accountOptions?: boolean }) {
  const id = useId();
  const appearance = useSyncExternalStore(subscribeAppearance, currentAppearance, () => initial);
  const { change, saving, message, failed } = useAppearanceController();
  return <div className="appearance-control">
    <div className="appearance">
      <label htmlFor={id}>{label}</label>
      <div className="select-wrap">
        <select id={id} value={appearance} disabled={saving} aria-describedby={message || saving ? `${id}-status` : undefined} onChange={(event) => { if (isAppearance(event.target.value)) void change(event.target.value); }}>
          <option value="system">{accountOptions ? "Follow device settings" : "System"}</option>
          <option value="light">{accountOptions ? "Light mode" : "Light"}</option>
          <option value="dark">{accountOptions ? "Dark mode" : "Dark"}</option>
        </select>
        <ChevronDown className="select-chevron" size={16} aria-hidden="true" />
      </div>
    </div>
    {(message || saving) && <p id={`${id}-status`} className="supporting appearance-feedback" role={failed ? "alert" : "status"}>{saving ? "Saving appearance…" : message}</p>}
  </div>;
}
