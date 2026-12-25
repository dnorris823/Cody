import { useEffect } from "react";
import morning from "./black-mesa-v2/assets/sky-am.webp";
import afternoon from "./black-mesa-v2/assets/sky-pm.webp";
import { useSceneTime } from "./hour.ts";
import type { ThemeTouches } from "./touches.ts";

// The touches the app asks for by name. The engine plays them, so this only
// passes the word on. Everything else is in black-mesa-v2/, loaded when needed.

/** The picture has a morning sun and an afternoon sun. Between these hours both shine. */
const [MORNING, AFTERNOON] = [10, 14];
const PM_STEPS = 24;

/** How much of the light is the afternoon's, 0 to 1. */
export function pmAt(when: Date): number {
  const hour = when.getHours() + when.getMinutes() / 60;
  const t = Math.min(1, Math.max(0, (hour - MORNING) / (AFTERNOON - MORNING)));
  return Math.round(t * PM_STEPS) / PM_STEPS;
}

/** The two skies, one color each. In dark it is always night. */
export const skyAt: ThemeTouches["skyAt"] = (_theme, mode, when) =>
  mode === "dark" ? null : `color-mix(in oklab, #c89d77 ${pmAt(when) * 100}%, #8facaf)`;

export const CASCADE_EVENT = "cody:black-mesa-cascade";

/** The desert's two skies over the slider in Settings, one fading into the other. */
export function DesertSky({ mode }: { mode: "light" | "dark" }) {
  const pm = pmAt(new Date(useSceneTime()));
  if (mode === "dark") return null;
  return (
    <div className="bm-hour" aria-hidden="true">
      <i style={{ backgroundImage: `url(${morning})` }} />
      <i style={{ backgroundImage: `url(${afternoon})`, opacity: pm }} />
    </div>
  );
}

/** The rare surprise: the test goes wrong, the power drops, the lights come back. */
export function ResonanceCascade() {
  useEffect(() => {
    window.dispatchEvent(new Event(CASCADE_EVENT));
  }, []);
  return null;
}
