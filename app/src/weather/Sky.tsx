import { clockOf, type Forecast, inches } from "../../shared/forecast.ts";
import { moonAt, nextMoon } from "../../shared/moon.ts";
import { Card } from "../components/ui.tsx";
import { dateWords } from "./words.ts";

const minutes = (day: { sunrise: string; sunset: string }) =>
  Math.round((Date.parse(day.sunset) - Date.parse(day.sunrise)) / 60_000);
function change(by: number): string {
  if (by === 0) return "Tomorrow is as long.";
  const much = Math.abs(by) === 1 ? "1 minute" : `${Math.abs(by)} minutes`;
  return `Tomorrow is ${much} ${by > 0 ? "longer" : "shorter"}.`;
}

/** The moon as it looks from north of the equator. */
function MoonFace({ lit, waxing }: { lit: number; waxing: boolean }) {
  const r = 17;
  const bend = Math.abs(1 - 2 * lit) * r;
  // The edge of the light bows out past the half, and in before it.
  const edge = lit > 0.5 ? 1 : 0;
  return (
    <svg className="weather-moon" width="42" height="42" viewBox="-21 -21 42 42" aria-hidden="true">
      <circle r={r} className="dark" />
      <path
        className="lit"
        d={`M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${bend} ${r} 0 0 ${edge} 0 ${-r}Z`}
        transform={waxing ? undefined : "scale(-1 1)"}
      />
    </svg>
  );
}

/** The sun and the moon, and how much rain there was and will be. */
export function SkyCard({
  forecast,
  zone,
}: {
  forecast: Forecast | null;
  zone: string | undefined;
}) {
  const at = Date.now();
  const moon = moonAt(at);
  const [full, dark] = [nextMoon("full", at), nextMoon("new", at)];
  const [today, tomorrow] = forecast?.days ?? [];
  const light = today && minutes(today);
  const ahead = forecast?.days.reduce((sum, d) => sum + d.rain, 0) ?? 0;
  const days = forecast?.days.length ?? 0;
  const next = [
    { name: "full", when: full },
    { name: "new", when: dark },
  ].sort((a, b) => a.when - b.when);
  return (
    <Card title="Sun, moon and rain">
      {today && light !== undefined && (
        <p>
          Sunrise at {clockOf(today.sunrise, zone)}, sunset at {clockOf(today.sunset, zone)}. That
          is {Math.floor(light / 60)} hours and {light % 60} minutes of day.{" "}
          {tomorrow && change(minutes(tomorrow) - light)}
        </p>
      )}
      <div className="weather-moonrow">
        <MoonFace {...moon} />
        <p>
          <strong>{moon.name}</strong>, {Math.round(moon.lit * 100)}% lit.{" "}
          {next.map(({ name, when }) => `It is ${name} on ${dateWords(when, zone)}. `)}
        </p>
      </div>
      {forecast && (
        <p>
          {forecast.rainBefore !== null &&
            `Rain and melted snow in the past seven days: ${inches(forecast.rainBefore) ?? "none"}. `}
          {`To come in the next ${days === 7 ? "seven" : days}: ${inches(ahead) ?? "none"}. `}
          <span className="muted">Both are estimates, not a gauge.</span>
        </p>
      )}
    </Card>
  );
}
