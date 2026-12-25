import { useState } from "react";
import { type Scope, ScopePicker, useSettings } from "../components/SettingScope.tsx";
import { ErrorNote, Page } from "../components/ui.tsx";
import { ThemePicker } from "../themes/ThemePicker.tsx";

/** Everything about how Cody looks. The rest of the settings are on the Settings page. */
export function ThemesPage() {
  const { settings, error, save } = useSettings();
  const [scope, setScope] = useState<Scope>("mine");
  return (
    <Page title="Themes">
      <ErrorNote error={error} />
      <ScopePicker scope={scope} onChange={setScope} />
      {settings && <ThemePicker settings={settings} scope={scope} save={save} />}
    </Page>
  );
}
