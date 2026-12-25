import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import type { ResolvedSetting } from "../../shared/settings.ts";
import type { Appearance, Mode, ThemeId } from "../../shared/themes.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { loadDayBrief } from "./dayBrief.ts";
import { holdHour } from "./hour.ts";
import {
  applyLook,
  type Look,
  readCachedLook,
  resolveMode,
  toLook,
  useReducedMotion,
  useSystemDark,
} from "./look.ts";
import { loadParts, NO_PARTS, type ThemeParts } from "./parts.ts";
import { type BuiltTheme, builtTheme } from "./registry.ts";
import { pickedHoliday } from "./sceneHoliday.ts";
import { pickedWeather } from "./sceneWeather.ts";
import type { ThemeTouches } from "./touches.ts";

interface ActiveLook {
  /** The theme on screen. A chosen theme that isn't built yet shows the default. */
  theme: ThemeId;
  appearance: Appearance;
  mode: Mode;
  touches: ThemeTouches;
  /** What the theme draws its own way. Null for the moment it takes to load. */
  parts: ThemeParts | null;
  /** Saves my own Light, Dark or Auto, for a theme with a switch of its own. */
  setAppearance: (appearance: Appearance) => Promise<void>;
}

const LookContext = createContext<ActiveLook | null>(null);

function lookFromSettings(settings: ResolvedSetting[]): Look {
  const value = (key: string) => settings.find((s) => s.key === key)?.effective;
  return toLook(value("theme"), value("appearance"));
}

/** The theme's own parts, fetched when it comes on screen. Null until they arrive. */
function useParts(theme: BuiltTheme): ThemeParts | null {
  const [loaded, setLoaded] = useState<{ id: ThemeId; parts: ThemeParts } | null>(null);
  const { id, parts: load } = theme;
  useEffect(() => {
    if (!load) return;
    let current = true;
    loadParts(load).then((parts) => current && setLoaded({ id, parts }));
    return () => {
      current = false;
    };
  }, [id, load]);
  if (!load) return NO_PARTS;
  return loaded?.id === id ? loaded.parts : null;
}

async function saveAppearance(appearance: Appearance): Promise<void> {
  await send("PUT", "/settings/appearance", { scope: "mine", value: appearance });
  notifyChanged();
}

/**
 * Applies the signed-in person's look and keeps it in step with their
 * settings and with the phone's dark mode. Until the settings load, it uses
 * the copy the last visit saved.
 */
export function LookProvider({ children }: { children: ReactNode }) {
  const { data } = useLoad(() => api<ResolvedSetting[]>("/settings"));
  const [cached] = useState(readCachedLook);
  const look = data ? lookFromSettings(data) : cached;
  const systemDark = useSystemDark();
  const reducedMotion = useReducedMotion();

  useLayoutEffect(() => {
    applyLook({ theme: look.theme, appearance: look.appearance }, systemDark);
  }, [look.theme, look.appearance, systemDark]);

  const hour = data?.find((s) => s.key === "timeOfDay")?.effective;
  useEffect(() => {
    if (hour !== undefined) holdHour(hour);
  }, [hour]);
  const weather = data?.find((s) => s.key === "pictureWeather")?.effective;
  useEffect(() => {
    if (weather !== undefined) pickedWeather.hold(weather);
  }, [weather]);
  const holiday = data?.find((s) => s.key === "pictureHoliday")?.effective;
  useEffect(() => {
    if (holiday !== undefined) pickedHoliday.hold(holiday);
  }, [holiday]);

  const theme = builtTheme(look.theme);
  const mode = resolveMode(look.appearance, systemDark);
  const touches = theme.touches ?? {};
  const Ambient = touches.Ambient;
  const parts = useParts(theme);
  const active: ActiveLook = {
    theme: theme.id,
    appearance: look.appearance,
    mode,
    touches,
    parts,
    setAppearance: saveAppearance,
  };
  return (
    <LookContext.Provider value={active}>
      {children}
      {Ambient && (
        <Ambient
          key={theme.id}
          theme={theme.id}
          mode={mode}
          reducedMotion={reducedMotion}
          loadDay={loadDayBrief}
        />
      )}
    </LookContext.Provider>
  );
}

export function useLook(): ActiveLook {
  const look = useContext(LookContext);
  if (!look) throw new Error("useLook outside LookProvider");
  return look;
}
