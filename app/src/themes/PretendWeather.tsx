import { kindOf, type WeatherNow } from "../../shared/weather.ts";
import { pretendWeather } from "../lib/weather.ts";

/** One of each, to look at every picture. The codes are the ones `kindOf` reads. */
const SAMPLES: Record<string, { code: number; cloud: number; t: number; wind?: number }> = {
  Clear: { code: 0, cloud: 0, t: 72 },
  "Partly cloudy": { code: 2, cloud: 0.45, t: 64 },
  Cloudy: { code: 3, cloud: 1, t: 52 },
  Foggy: { code: 45, cloud: 0.8, t: 41 },
  Drizzling: { code: 53, cloud: 1, t: 46 },
  Raining: { code: 63, cloud: 1, t: 44 },
  "Raining hard": { code: 65, cloud: 1, t: 47, wind: 18 },
  Snowing: { code: 73, cloud: 1, t: 30 },
  "Snowing hard": { code: 75, cloud: 1, t: 27, wind: 16 },
  Windy: { code: 1, cloud: 0.3, t: 57, wind: 26 },
  Thundering: { code: 95, cloud: 1, t: 61, wind: 14 },
};
let chosen = "";

export function sample(name: string): WeatherNow | null {
  const one = SAMPLES[name];
  if (!one) return null;
  const wind = one.wind ?? 5;
  const at = new Date().toISOString();
  return {
    at,
    temperature: one.t,
    feelsLike: one.t - 3,
    ...kindOf(one.code),
    cloud: one.cloud,
    wind,
    gusts: Math.round(wind * 1.5),
  };
}

/** Development only: the picture in weather that isn't there, until the page loads again. */
export function PretendWeather() {
  return (
    <label className="form">
      Weather in the picture
      <select
        defaultValue={chosen}
        onChange={(e) => {
          chosen = e.target.value;
          pretendWeather(sample(chosen));
        }}
      >
        <option value="">As it is</option>
        {Object.keys(SAMPLES).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  );
}
