import { useEffect, useRef } from "react";
import type { ResolvedSetting, SettingValue } from "../../shared/settings.ts";
import { APPEARANCES, type Mode, type ThemeId, themeLabel } from "../../shared/themes.ts";
import type { SaveSetting, Scope } from "../components/SettingScope.tsx";
import { Card } from "../components/ui.tsx";
import { coverOf } from "./covers.ts";
import { type Look, resolveMode, toLook, useReducedMotion, useSystemDark } from "./look.ts";
import { type ThemeOption, useThemeOption, writeThemeOption } from "./options.ts";
import { PictureHoliday } from "./PictureHoliday.tsx";
import { PictureWeather } from "./PictureWeather.tsx";
import { builtTheme, builtThemes } from "./registry.ts";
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
      {builtThemes().map(({ id }) => (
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

/** One of the active theme's own switches. It belongs to this device. */
function OptionSwitch({ theme, option }: { theme: ThemeId; option: ThemeOption }) {
  const on = useThemeOption(theme, option.key);
  return (
    <label className="look-option">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => writeThemeOption(theme, option.key, e.target.checked)}
      />
      <span>
        <strong>{option.label}</strong>
        <span className="muted small">{option.help}</span>
      </span>
    </label>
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
  if (!theme || !appearance) return null;

  const family = toLook(theme.family, appearance.family);
  const forAll = scope === "family";
  const shown = forAll ? family : toLook(theme.effective, appearance.effective);
  const mode = resolveMode(shown.appearance, systemDark);
  const { touches = {}, options = [] } = builtTheme(shown.theme);
  const { HourView } = touches;
  const own = theme.mine !== null || appearance.mine !== null;
  const set = (key: "theme" | "appearance", value: SettingValue) =>
    save(key, scope, !forAll && value === family[key] ? null : value);

  return (
    <div className="themes">
      <ThemeChoices shown={shown.theme} mode={mode} onPick={(id) => set("theme", id)} />
      <Card title={themeLabel(shown.theme)}>
        {!forAll && HourView && (
          <HourView key={`view ${shown.theme}`} theme={shown.theme} mode={mode} />
        )}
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
            <p className="muted small look-note">Auto follows the phone.</p>
          )}
        </div>
        {!forAll && timeOfDay && touches.skyAt && (
          <TimeOfDay
            key={`time ${shown.theme}`}
            setting={timeOfDay}
            theme={shown.theme}
            mode={mode}
            skyAt={touches.skyAt}
            save={(value) => save("timeOfDay", "mine", value)}
          />
        )}
        {!forAll && touches.holidays && (
          <PictureHoliday save={(value) => save("pictureHoliday", "mine", value)} />
        )}
        {touches.Weather && (
          <>
            {!forAll && <PictureWeather save={(value) => save("pictureWeather", "mine", value)} />}
            <TownSetting />
          </>
        )}
        {!forAll &&
          options.map((option) => (
            <OptionSwitch key={option.key} theme={shown.theme} option={option} />
          ))}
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
    </div>
  );
}
