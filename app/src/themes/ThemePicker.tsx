import type { ResolvedSetting, SettingValue } from "../../shared/settings.ts";
import { APPEARANCES, type Mode, type ThemeId, themeLabel } from "../../shared/themes.ts";
import { Card } from "../components/ui.tsx";
import { resolveMode, toLook, useSystemDark } from "./look.ts";
import { type ThemeOption, useThemeOption, writeThemeOption } from "./options.ts";
import { builtTheme, builtThemes } from "./registry.ts";
import { TimeOfDay } from "./TimeOfDay.tsx";
import { TownSetting } from "./TownSetting.tsx";

type Save = (key: string, scope: "family" | "mine", value: SettingValue | null) => void;

/**
 * A small piece of Cody drawn in one theme and mode: a chore card, a button
 * and a Cody button. It uses the theme's own tokens, so it is a live preview.
 */
function ThemePreview({ theme, mode }: { theme: ThemeId; mode: Mode }) {
  return (
    <span className="theme-preview" data-theme={theme} data-mode={mode} aria-hidden="true">
      <span className="theme-preview-card">
        <span className="theme-preview-check" />
        <span className="theme-preview-lines">
          <span className="theme-preview-title">Aa</span>
          <span className="theme-preview-muted" />
        </span>
      </span>
      <span className="theme-preview-buttons">
        <span className="theme-preview-button theme-preview-accent" />
        <span className="theme-preview-button theme-preview-cody" />
      </span>
    </span>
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

/** The theme, and Light, Dark or Auto: yours, or the family's default. */
export function LookCard({
  settings,
  scope,
  save,
}: {
  settings: ResolvedSetting[];
  scope: "mine" | "family";
  save: Save;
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
  const touches = builtTheme(shown.theme).touches ?? {};
  const own = theme.mine !== null || appearance.mine !== null;
  const set = (key: "theme" | "appearance", value: string) =>
    save(key, scope, !forAll && value === family[key] ? null : value);
  const familyLabel = `${themeLabel(family.theme)}, ${
    APPEARANCES.find((a) => a.value === family.appearance)?.label ?? family.appearance
  }`;

  return (
    <Card>
      <fieldset className="theme-picker">
        <legend className="sr-only">Theme</legend>
        {builtThemes().map(({ id }) => (
          <label key={id} className="theme-option">
            <span className="theme-previews">
              <ThemePreview theme={id} mode="light" />
              <ThemePreview theme={id} mode="dark" />
            </span>
            <span className="theme-option-label">
              <input
                className="theme-radio"
                type="radio"
                name="theme"
                value={id}
                checked={shown.theme === id}
                onChange={() => set("theme", id)}
              />
              {themeLabel(id)}
            </span>
          </label>
        ))}
      </fieldset>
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
        <p className="muted small look-note">Auto follows the phone.</p>
      </div>
      {!forAll && timeOfDay && touches.skyAt && (
        <TimeOfDay
          key={shown.theme}
          setting={timeOfDay}
          theme={shown.theme}
          mode={resolveMode(shown.appearance, systemDark)}
          touches={touches}
          save={(value) => save("timeOfDay", "mine", value)}
        />
      )}
      {touches.Weather && <TownSetting />}
      {!forAll &&
        (builtTheme(shown.theme).options ?? []).map((option) => (
          <OptionSwitch key={option.key} theme={shown.theme} option={option} />
        ))}
      {own && (
        <p className="setting-differs">
          {forAll ? "You have your own." : `Only for you. The family has ${familyLabel}.`}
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
  );
}
