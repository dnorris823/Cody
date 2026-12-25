import { type Air, aqiName, SOURCES } from "../../shared/forecast.ts";
import { Card } from "../components/ui.tsx";
import { momentWords } from "./words.ts";

/** From here on, the index says the air is worth a thought. */
const WORSE = 50;

export function AirCard({ air, zone }: { air: Air | null; zone: string | undefined }) {
  const now = air?.hours[0];
  if (!air || !now) {
    return (
      <Card title="Air and smoke">
        <p className="weather-gone">
          Cody couldn't get the air quality. For smoke, look at <SmokeMap />.
        </p>
      </Card>
    );
  }
  const worst = air.hours.slice(0, 48).reduce((a, b) => (b.aqi > a.aqi ? b : a));
  const same = aqiName(worst.aqi) === aqiName(now.aqi);
  return (
    <Card title="Air and smoke">
      <p className="weather-fact">
        <strong>{aqiName(now.aqi)}</strong>, {now.aqi} on the index that ends at 500.
      </p>
      <p>
        Fine particles, which smoke is made of: {now.fine} µg/m³.{" "}
        {worst.aqi > WORSE &&
          !same &&
          `${aqiName(worst.aqi)} air is likely around ${momentWords(worst.at, zone)}.`}
      </p>
      <Smoke />
    </Card>
  );
}

const SmokeMap = () => (
  <a href={SOURCES.smoke.url} target="_blank" rel="noreferrer">
    {SOURCES.smoke.text}
  </a>
);
const Smoke = () => (
  <p className="muted small">
    This comes from a model of the wide area, so it can miss smoke from a fire nearby. Look at{" "}
    <SmokeMap /> for that.
  </p>
);
