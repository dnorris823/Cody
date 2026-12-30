import { useState } from "react";
import { APP_ICONS, iconFor } from "../../shared/appIcons.ts";
import type { ResolvedSetting } from "../../shared/settings.ts";
import { Card } from "../components/ui.tsx";

/** The icon on this person's home screen. */
export function AppIcon({
  setting,
  save,
}: {
  setting: ResolvedSetting;
  save: (value: string) => Promise<boolean>;
}) {
  // Shows at once, and goes back if it didn't save.
  const [picked, setPicked] = useState<string | null>(null);
  const shown = picked ?? iconFor(setting.effective);
  const pick = async (value: string) => {
    setPicked(value);
    if (!(await save(value))) setPicked(null);
  };
  return (
    <Card title="App icon">
      <div>
        <fieldset className="icon-picker">
          <legend className="sr-only">App icon</legend>
          {APP_ICONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={shown === value}
              aria-label={label}
              title={label}
              onClick={() => pick(value)}
            >
              <img src={`/icons/${value}/icon.svg`} alt="" width={48} height={48} />
            </button>
          ))}
        </fieldset>
        <p className="muted small look-note">
          A home screen keeps the icon it has. To change it there, remove Cody and add it again. On
          an iPhone, then turn notifications on again too.
        </p>
      </div>
    </Card>
  );
}
