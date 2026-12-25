import { useEffect, useMemo, useRef, useState } from "react";
import type { ResolvedSetting } from "../../shared/settings.ts";
import type { Mode, ThemeId } from "../../shared/themes.ts";
import { CLOCK, heldAt, hourValue, minutesOf, sceneTime, tryHour } from "./hour.ts";
import type { ThemeTouches } from "./touches.ts";

/** A thumb on the slider stops this often. */
const STEP = 5;
const LAST = 24 * 60 - STEP;
/** How long the slider rests before Cody saves, so one drag is one change in the history. */
const REST_MS = 600;
/** How many places on the slider get the sky's own color. */
const STOPS = 48;

const shown = (minutes: number) =>
  heldAt(minutes).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/**
 * Follow the clock, or hold the light at an hour. Moving the slider moves the sun at once,
 * on this page and in the small picture over it.
 */
export function TimeOfDay({
  setting,
  theme,
  mode,
  touches,
  save,
}: {
  setting: ResolvedSetting;
  theme: ThemeId;
  mode: Mode;
  touches: ThemeTouches;
  save: (value: string) => void;
}) {
  const saved = minutesOf(setting.effective);
  const [picked, setPicked] = useState(saved);
  useEffect(() => setPicked(saved), [saved]);

  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; send: () => void } | null>(null);
  const later = (value: string) => {
    clearTimeout(waiting.current?.timer);
    const send = () => {
      clearTimeout(waiting.current?.timer);
      waiting.current = null;
      save(value);
    };
    waiting.current = { send, timer: setTimeout(send, REST_MS) };
  };
  // Leaving the page saves what the slider says.
  useEffect(
    () => () => {
      waiting.current?.send();
      tryHour(null);
    },
    [],
  );

  const pick = (minutes: number) => {
    setPicked(minutes);
    tryHour(minutes);
    later(hourValue(minutes));
  };
  const follow = () => {
    clearTimeout(waiting.current?.timer);
    waiting.current = null;
    setPicked(null);
    tryHour(null);
    save(CLOCK);
  };
  const hold = () => {
    const now = sceneTime();
    pick((Math.round((now.getHours() * 60 + now.getMinutes()) / STEP) * STEP) % (LAST + STEP));
  };

  const { skyAt, HourView } = touches;
  const sky = useMemo(
    () =>
      Array.from({ length: STOPS + 1 }, (_, n) => skyAt?.(theme, mode, heldAt(n * (1440 / STOPS)))),
    [skyAt, theme, mode],
  );
  if (!skyAt) return null;
  const oneLight = sky.includes(null);
  return (
    <div className="look-hour">
      <div className="look-appearance">
        <strong id="hour-label">Time of day</strong>
        <fieldset className="segmented" aria-labelledby="hour-label">
          <button type="button" aria-pressed={picked === null} onClick={follow}>
            Follow the clock
          </button>
          <button
            type="button"
            aria-pressed={picked !== null}
            onClick={() => picked === null && hold()}
          >
            {picked === null ? "Hold it still" : `Held at ${shown(picked)}`}
          </button>
        </fieldset>
      </div>
      {oneLight ? (
        <p className="muted small look-note">In dark, this theme is always at night.</p>
      ) : (
        <>
          {HourView && <HourView theme={theme} mode={mode} />}
          {picked !== null && (
            <input
              type="range"
              className="hour-slider"
              aria-label="Hour"
              aria-valuetext={shown(picked)}
              min={0}
              max={LAST}
              step={STEP}
              value={picked}
              style={
                { "--hour-track": `linear-gradient(90deg, ${sky.join()})` } as React.CSSProperties
              }
              onChange={(e) => pick(Number(e.target.value))}
            />
          )}
          <p className="muted small look-note">
            {picked === null
              ? "The light in the picture follows the sun."
              : "Move the slider and the sun moves. Only the light holds still."}
          </p>
        </>
      )}
    </div>
  );
}
