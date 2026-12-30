import { useEffect, useRef } from "react";
import type { ResolvedSetting, SettingValue } from "../../shared/settings.ts";
import { APPEARANCES, type Mode, type ThemeId, themeLabel } from "../../shared/themes.ts";
import type { SaveSetting, Scope } from "../components/SettingScope.tsx";
import { Card } from "../components/ui.tsx";
import { AppIcon } from "./AppIcon.tsx";
import { coverOf } from "./covers.ts";
import { type Look, resolveMode, toLook, useReducedMotion, useSystemDark } from "./look.ts";
import { PictureHoliday } from "./PictureHoliday.tsx";
import { PictureWeather } from "./PictureWeather.tsx";
import { allThemes, themeFor } from "./registry.ts";
import { TimeOfDay } from "./TimeOfDay.tsx";
import { TownSetting } from "./TownSetting.tsx";

/** Every theme, as a picture of the first page in it. */
function ThemeChoices({
  shown,
  mode,
  onPick,
}: {
  shown: ThemeId;
  mode: Mode;
  onPick: (theme: ThemeId) => void;
}) {
  const list = useRef<HTMLFieldSetElement>(null);
  // On a phone the choices go on past the edge, so the one in use comes into view.
  const opened = useRef(false);
  const still = useReducedMotion();
  useEffect(() => {
    const box = list.current;
    const on = box?.querySelector<HTMLElement>(`[data-theme-choice="${shown}"]`);
    if (!box || !on) return;
    box.scrollTo({
      left: on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2,
      behavior: opened.current && !still ? "smooth" : "instant",
    });
    opened.current = true;
  }, [shown, still]);
  return (
    <fieldset ref={list} className="theme-picker">
      <legend className="sr-only">Theme</legend>
      {allThemes().map(({ id }) => (
        <label key={id} className="theme-option" data-theme-choice={id}>
          <img src={coverOf(id, mode)} alt="" width={390} height={260} decoding="async" />
          <span className="theme-option-label">
            <input
              className="theme-radio"
              type="radio"
              name="theme"
              value={id}
              checked={shown === id}
              onChange={() => onPick(id)}
            />
            {themeLabel(id)}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

const lookLabel = ({ theme, appearance }: Look) =>
  `${themeLabel(theme)}, ${APPEARANCES.find((a) => a.value === appearance)?.label ?? appearance}`;

/** The theme, and under or beside it everything that theme lets a person set. */
export function ThemePicker({
  settings,
  scope,
  save,
}: {
  settings: ResolvedSetting[];
  scope: Scope;
  save: SaveSetting;
}) {
  const systemDark = useSystemDark();
  const find = (key: string) => settings.find((s) => s.key === key);
  const theme = find("theme");
  const appearance = find("appearance");
  const timeOfDay = find("timeOfDay");
  const appIcon = find("appIcon");
  if (!theme || !appearance) return null;

  const family = toLook(theme.family, appearance.family);
  const forAll = scope === "family";
  const shown = forAll ? family : toLook(theme.effective, appearance.effective);
  const mode = resolveMode(shown.appearance, systemDark);
  const {
    bare,
    touches: { HourView, skyAt },
  } = themeFor(shown.theme);
  // What is set for a picture, where there is one. The town has a button on the Weather page too.
  const pictured = !forAll && !bare;
  const own = theme.mine !== null || appearance.mine !== null;
  const set = (key: "theme" | "appearance", value: SettingValue) =>
    save(key, scope, !forAll && value === family[key] ? null : value);

  return (
    <div className="themes">
      <ThemeChoices shown={shown.theme} mode={mode} onPick={(id) => set("theme", id)} />
      <Card title={themeLabel(shown.theme)}>
        {pictured && <HourView key={`view ${shown.theme}`} theme={shown.theme} mode={mode} />}
        <div className="look-appearance">
          <strong id="appearance-label">Light or dark</strong>
          <fieldset className="segmented" aria-labelledby="appearance-label">
            {APPEARANCES.map((a) => (
              <button
                key={a.value}
                type="button"
                aria-pressed={shown.appearance === a.value}
                onClick={() => set("appearance", a.value)}
              >
                {a.label}
              </button>
            ))}
          </fieldset>
          {shown.appearance === "auto" && (
            <p className="muted small look-note">Auto follows this device.</p>
          )}
        </div>
        {pictured && timeOfDay && (
          <TimeOfDay
            key={`time ${shown.theme}`}
            setting={timeOfDay}
            theme={shown.theme}
            mode={mode}
            skyAt={skyAt}
            save={(value) => save("timeOfDay", "mine", value)}
          />
        )}
        {pictured && <PictureHoliday save={(value) => save("pictureHoliday", "mine", value)} />}
        {pictured && <PictureWeather save={(value) => save("pictureWeather", "mine", value)} />}
        {!bare && <TownSetting />}
        {own && (
          <p className="setting-differs">
            {forAll ? "You have your own." : `Only for you. The family has ${lookLabel(family)}.`}
            {!forAll && (
              <button
                type="button"
                className="today-link"
                onClick={() => {
                  if (theme.mine !== null) save("theme", "mine", null);
                  if (appearance.mine !== null) save("appearance", "mine", null);
                }}
              >
                Use the family's
              </button>
            )}
          </p>
        )}
      </Card>
      {!forAll && appIcon && (
        <AppIcon setting={appIcon} save={(value) => save("appIcon", "mine", value)} />
      )}
    </div>
  );
}
