import { createContext, type ReactNode, useContext, useLayoutEffect, useState } from "react";
import type { ResolvedSetting } from "../../shared/settings.ts";
import type { Appearance, Mode, ThemeId } from "../../shared/themes.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { loadDayBrief } from "./dayBrief.ts";
import {
  applyLook,
  type Look,
  readCachedLook,
  resolveMode,
  toLook,
  useReducedMotion,
  useSystemDark,
} from "./look.ts";
import { builtTheme } from "./registry.ts";
import type { ThemeTouches } from "./touches.ts";

interface ActiveLook {
  /** The theme on screen. A chosen theme that isn't built yet shows the default. */
  theme: ThemeId;
  appearance: Appearance;
  mode: Mode;
  touches: ThemeTouches;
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
  const reducedMotion = useReducedMotion();

  useLayoutEffect(() => {
    applyLook({ theme: look.theme, appearance: look.appearance }, systemDark);
  }, [look.theme, look.appearance, systemDark]);

  const theme = builtTheme(look.theme);
  const mode = resolveMode(look.appearance, systemDark);
  const touches = theme.touches ?? {};
  const Ambient = touches.Ambient;
  const active: ActiveLook = { theme: theme.id, appearance: look.appearance, mode, touches };
  return (
    <LookContext.Provider value={active}>
      {children}
      {Ambient && (
        <Ambient key={theme.id} mode={mode} reducedMotion={reducedMotion} loadDay={loadDayBrief} />
      )}
    </LookContext.Provider>
  );
}

export function useLook(): ActiveLook {
  const look = useContext(LookContext);
  if (!look) throw new Error("useLook outside LookProvider");
  return look;
}
