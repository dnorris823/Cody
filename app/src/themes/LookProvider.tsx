import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { iconFor } from "../../shared/appIcons.ts";
import type { ResolvedSetting } from "../../shared/settings.ts";
import type { Mode, ThemeId } from "../../shared/themes.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { holdHour } from "./hour.ts";
import {
  applyLook,
  type Look,
  readCachedLook,
  resolveMode,
  toLook,
  useSystemDark,
} from "./look.ts";
import { themeFor } from "./registry.ts";
import { pickedHoliday } from "./sceneHoliday.ts";
import { pickedWeather } from "./sceneWeather.ts";
import type { ThemeTouches } from "./touches.ts";

interface ActiveLook {
  /** The theme on screen. A chosen theme that has retired shows the default. */
  theme: ThemeId;
  mode: Mode;
  touches: ThemeTouches;
  /** The theme is only boxes to tick. See `bare` in registry.ts. */
  bare: boolean;
}

const LookContext = createContext<ActiveLook | null>(null);

function lookFromSettings(settings: ResolvedSetting[]): Look {
  const value = (key: string) => settings.find((s) => s.key === key)?.effective;
  return toLook(value("theme"), value("appearance"));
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

  const icon = data?.find((s) => s.key === "appIcon")?.effective;
  useEffect(() => {
    if (icon === undefined) return;
    // The address changes, so a browser that kept the last icon asks for this one.
    for (const rel of ["icon", "apple-touch-icon"]) {
      const link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (link) link.href = `${link.href.split("?")[0]}?${iconFor(icon)}`;
    }
  }, [icon]);

  const theme = themeFor(look.theme);
  const mode = resolveMode(look.appearance, systemDark);
  const { touches } = theme;
  const { Ambient } = touches;
  return (
    <LookContext.Provider value={{ theme: theme.id, mode, touches, bare: theme.bare === true }}>
      {children}
      <Ambient key={theme.id} theme={theme.id} mode={mode} />
    </LookContext.Provider>
  );
}

export function useLook(): ActiveLook {
  const look = useContext(LookContext);
  if (!look) throw new Error("useLook outside LookProvider");
  return look;
}
