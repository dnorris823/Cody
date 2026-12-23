import type { ResolvedSetting, SettingValue } from "../../shared/settings.ts";
import { APPEARANCES, type Mode, type ThemeId, themeLabel } from "../../shared/themes.ts";
import { Card } from "../components/ui.tsx";
import { toLook } from "./look.ts";
import { type ThemeOption, useThemeOption, writeThemeOption } from "./options.ts";
import { builtTheme, builtThemes } from "./registry.ts";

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

/** Each person's theme and Light, Dark or Auto, with the family default under them. */
export function LookCard({ settings, save }: { settings: ResolvedSetting[]; save: Save }) {
  const find = (key: string) => settings.find((s) => s.key === key);
  const theme = find("theme");
  const appearance = find("appearance");
  if (!theme || !appearance) return null;

  const mine = toLook(theme.effective, appearance.effective);
  const family = toLook(theme.family, appearance.family);
  const overridden = theme.mine !== null || appearance.mine !== null;
  const differs = mine.theme !== family.theme || mine.appearance !== family.appearance;
  const familyLabel = `${themeLabel(family.theme)}, ${
    APPEARANCES.find((a) => a.value === family.appearance)?.label ?? family.appearance
  }`;

  return (
    <Card title="Theme">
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
                checked={mine.theme === id}
                onChange={() => save("theme", "mine", id)}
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
              aria-pressed={mine.appearance === a.value}
              onClick={() => save("appearance", "mine", a.value)}
            >
              {a.label}
            </button>
          ))}
        </fieldset>
        <p className="muted small look-note">Auto follows the phone.</p>
      </div>
      {(builtTheme(mine.theme).options ?? []).map((option) => (
        <OptionSwitch key={option.key} theme={mine.theme} option={option} />
      ))}
      <div className="look-family">
        <p className="muted small look-note">The family default is {familyLabel}.</p>
        <div className="button-row">
          {overridden && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                if (theme.mine !== null) save("theme", "mine", null);
                if (appearance.mine !== null) save("appearance", "mine", null);
              }}
            >
              Use the family default
            </button>
          )}
          {differs && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                if (mine.theme !== family.theme) save("theme", "family", mine.theme);
                if (mine.appearance !== family.appearance) {
                  save("appearance", "family", mine.appearance);
                }
              }}
            >
              Make mine the family default
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}
