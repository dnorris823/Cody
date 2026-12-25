import { useEffect } from "react";
import {
  isPictureWeather,
  type PictureWeather as Kind,
  OUTSIDE,
  PICTURE_WEATHER,
  pictureLike,
} from "../../shared/weather.ts";
import { useWeather } from "../lib/weather.ts";
import { tryWeather, usePickedWeather } from "./sceneWeather.ts";

const KINDS = Object.entries(PICTURE_WEATHER) as Array<[Kind, { label: string }]>;

/**
 * The weather outside, or a kind the person likes. A tap changes the pictures at once, on
 * this page and behind it. The words about the weather stay as they are.
 */
export function PictureWeather({ save }: { save: (value: string) => Promise<boolean> }) {
  const picked = usePickedWeather();
  const outside = useWeather();
  useEffect(() => () => tryWeather(null), []);

  const pick = async (value: string) => {
    tryWeather(value);
    if (!(await save(value))) tryWeather(null);
  };
  const own = isPictureWeather(picked) ? picked : null;
  return (
    <div className="look-part">
      <div className="look-appearance">
        <strong id="weather-label">Weather</strong>
        <fieldset className="segmented" aria-labelledby="weather-label">
          <button type="button" aria-pressed={own === null} onClick={() => pick(OUTSIDE)}>
            Follow the weather outside
          </button>
          <button
            type="button"
            aria-pressed={own !== null}
            onClick={() => own === null && pick(pictureLike(outside))}
          >
            Pick one
          </button>
        </fieldset>
      </div>
      {own && (
        <fieldset className="look-kinds">
          <legend className="sr-only">Weather in the picture</legend>
          {KINDS.map(([value, { label }]) => (
            <button
              key={value}
              type="button"
              className={value === own ? "pill on" : "pill"}
              aria-pressed={value === own}
              onClick={() => pick(value)}
            >
              {label}
            </button>
          ))}
        </fieldset>
      )}
      <p className="muted small look-note">
        {own
          ? "Only the picture changes. The words by the date still say the real weather."
          : outside
            ? "The picture has the weather in your town."
            : "The picture gets the weather in your town, once there is one below."}
      </p>
    </div>
  );
}
