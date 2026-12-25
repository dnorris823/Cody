// What the Settings page and the Themes page share: whose choice a change is, and saving it.

import { type ReactNode, useState } from "react";
import {
  choiceLabel,
  type ResolvedSetting,
  SETTINGS,
  type SettingDef,
  type SettingKey,
  type SettingValue,
} from "../../shared/settings.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

/** Whose choice the page changes: only yours, or the default for everyone. */
export type Scope = "mine" | "family";
/** Says whether it saved. */
export type SaveSetting = (
  key: SettingKey,
  scope: Scope,
  value: SettingValue | null,
) => Promise<boolean>;

export function useSettings() {
  const { data, error } = useLoad(() => api<ResolvedSetting[]>("/settings"));
  const [saveError, setSaveError] = useState<string | null>(null);
  const save: SaveSetting = async (key, scope, value) => {
    setSaveError(null);
    try {
      await send("PUT", `/settings/${key}`, { scope, value });
      notifyChanged();
      return true;
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
      return false;
    }
  };
  return { settings: data, error: error ?? saveError, save };
}

/** "For me" or "For the family". One person alone has nothing to choose. */
export function ScopePicker({
  scope,
  onChange,
}: {
  scope: Scope;
  onChange: (scope: Scope) => void;
}) {
  if (useSession().users.length === 1) return null;
  const option = (value: Scope, label: ReactNode) => (
    <button type="button" aria-pressed={scope === value} onClick={() => onChange(value)}>
      {label}
    </button>
  );
  return (
    <div className="settings-scope">
      <fieldset className="segmented" aria-label="Whose settings">
        {option("mine", "For me")}
        {option("family", "For the family")}
      </fieldset>
      <p className="muted small" data-scope={scope}>
        {scope === "mine"
          ? "What you change here is only for you."
          : "What you change here is for everyone who hasn't set their own."}
      </p>
    </div>
  );
}

/** Says so when yours isn't the family's, and offers the family's. */
export function Differs({
  setting,
  scope,
  save,
}: {
  setting: ResolvedSetting;
  scope: Scope;
  save: SaveSetting;
}) {
  const def: SettingDef<SettingValue> = SETTINGS[setting.key];
  if (def.personal || setting.mine === null) return null;
  if (scope === "family") {
    return (
      <p className="setting-differs">You have your own: {shownValue(setting, setting.mine)}.</p>
    );
  }
  return (
    <p className="setting-differs">
      Only for you. The family has {shownValue(setting, setting.family)}.
      <button type="button" className="today-link" onClick={() => save(setting.key, "mine", null)}>
        Use the family's
      </button>
    </p>
  );
}

/** "8:00 PM", "off", "Draft a plan". */
function shownValue({ key }: ResolvedSetting, value: SettingValue): string {
  const def: SettingDef<SettingValue> = SETTINGS[key];
  if (def.kind !== "time") return choiceLabel(key, value);
  const [hours = 0, minutes = 0] = String(value).split(":").map(Number);
  return new Date(2027, 0, 1, hours, minutes).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}
