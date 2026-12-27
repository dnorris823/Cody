// The weather where the family lives, or where this device is. The theme's picture shows
// the forecast: pull the tape or the picture, and the scene goes with it.

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clockOf,
  dayOf,
  FORECAST_OLD_MS,
  type Forecast,
  hourIn,
  hourWords,
  isCalm,
  type WeatherPage as Page,
  pointOf,
} from "../../shared/forecast.ts";
import { wetWords } from "../../shared/skyWords.ts";
import { isWindy, type WeatherNow } from "../../shared/weather.ts";
import { PageBox } from "../components/PageFrame.tsx";
import { Card, ErrorNote } from "../components/ui.tsx";
import { WeatherMark } from "../components/WeatherMark.tsx";
import { type Device, look, useDevice } from "../lib/devicePlace.ts";
import { useWeatherPage } from "../lib/weather.ts";
import { showMoment } from "../themes/hour.ts";
import { HeadPrint } from "../themes/SmallPrint.tsx";
import { showForecast } from "../themes/sceneWeather.ts";
import { TownSetting } from "../themes/TownSetting.tsx";
import { AirCard } from "../weather/Air.tsx";
import { WindArrow } from "../weather/Arrow.tsx";
import { DaysCard } from "../weather/Days.tsx";
import { placeWords, troubleWords } from "../weather/deviceWords.ts";
import { PlacesCards } from "../weather/Places.tsx";
import { RadarCard } from "../weather/Radar.tsx";
import { RainAndWind } from "../weather/RainAndWind.tsx";
import { SkyCard } from "../weather/Sky.tsx";
import { Sources } from "../weather/Sources.tsx";
import { Tape, type TapeHandle, usePull } from "../weather/Tape.tsx";
import { NoWarnings, WarningCards } from "../weather/Warnings.tsx";
import "../weather/weather.css";
import { dayName } from "../weather/words.ts";

/** The light in the picture moves in steps this long. A smaller one can't be seen. */
const LIGHT_MS = 10 * 60_000;

/** Puts the forecast in the picture, and takes it out when the page closes. */
function useScene(forecast: Forecast | null, now: WeatherNow | null, hour: number) {
  const on = forecast !== null;
  const { hours = [] } = forecast ?? {};
  const first = hours[0];
  const near = hours[Math.min(hours.length - 1, Math.round(hour))];
  const sky = Math.round(hour) === 0 ? (now ?? first) : near;
  const start = first ? Date.parse(first.at) : 0;
  const moment = Math.round((start + hour * 3_600_000) / LIGHT_MS) * LIGHT_MS;
  const atNow = hour < 0.5;
  useEffect(() => {
    if (!on) return;
    const at = atNow ? new Date() : new Date(moment);
    showMoment(at, at.getHours() * 60 + at.getMinutes());
  }, [on, atNow, moment]);
  useEffect(() => {
    if (on && sky) showForecast(sky);
  }, [on, sky]);
  useEffect(
    () => () => {
      showMoment(null);
      showForecast(null);
    },
    [],
  );
  return on;
}

export function WeatherPage() {
  const { page, error, reload, zone } = useWeatherPage();
  const [hour, setHour] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const tape = useRef<TapeHandle>(null);
  const device = useDevice();
  const somewhere = Boolean(page?.town ?? page?.device);
  const forecast = page?.forecast ?? null;
  const now = page?.now ?? null;
  const scene = useScene(forecast, now, hour);
  const pull = usePull(scroller, 1.5, true);
  const hours = forecast?.hours;
  const sum = useMemo(() => hours && wetWords(hours, zone), [hours, zone]);
  const goToDay = useCallback(
    (date: string) => {
      const midday = (hours ?? []).findIndex(
        (h) => dayOf(h.at, zone) === date && hourIn(h.at, zone) === 12,
      );
      tape.current?.go(dayOf(Date.now(), zone) === date ? 0 : Math.max(0, midday));
      window.scrollTo({ top: 0 });
    },
    [hours, zone],
  );

  return (
    <PageBox name={scene ? "weather scenic" : "weather"}>
      <header className="page-head" {...(scene && pull.handlers)}>
        <div>
          <h1>
            Weather
            <HeadPrint />
          </h1>
          {page && somewhere && device.on && (
            <p className="weather-where">{placeWords(page, device)}</p>
          )}
          {somewhere && (
            <Said
              forecast={forecast}
              now={now}
              hour={Math.round(hour)}
              zone={zone}
              onNow={() => tape.current?.go(0)}
            />
          )}
        </div>
      </header>
      <div className="page-body">
        <ErrorNote error={error} />
        {!page && !error && device.looking && <p className="muted">Looking for this device…</p>}
        <DeviceNote device={device} />
        {page && !somewhere && (
          <Card title="Weather for which place?">
            <p>Pick the town you live in, or use this device's location.</p>
            <TownSetting onSaved={reload} />
          </Card>
        )}
        {page && somewhere && (
          <>
            <WarningCards warnings={page.warnings} zone={zone} />
            {forecast ? (
              <section className="weather-ahead" aria-label="The next hours">
                <p className="weather-sum">{sum}</p>
                <Tape
                  forecast={forecast}
                  zone={zone}
                  hour={hour}
                  onHour={setHour}
                  scroller={scroller}
                  handle={tape}
                />
                <Age forecast={forecast} zone={zone} />
              </section>
            ) : (
              <p className="weather-gone">
                Cody couldn't get the forecast. It tries again in a few minutes.
              </p>
            )}
            <NoWarnings warnings={page.warnings} zone={zone} />
            <Parts page={page} zone={zone} onDay={goToDay} onChanged={reload} />
          </>
        )}
      </div>
    </PageBox>
  );
}

/** Why this isn't the weather here, once that matters, with the button that tries again. */
function DeviceNote({ device }: { device: Device }) {
  const { on, at, old, looking, trouble } = device;
  if (!on || !trouble || (at !== null && !old)) return null;
  return (
    <p className="weather-device" role="status">
      {troubleWords(trouble, "Look again")}
      <button type="button" disabled={looking} onClick={() => void look(true)}>
        {looking ? "Looking…" : "Look again"}
      </button>
    </p>
  );
}

/** Everything that stays the same while the tape moves. */
const Parts = memo(function Parts({
  page,
  zone,
  onDay,
  onChanged,
}: {
  page: Page;
  zone: string | undefined;
  onDay: (date: string) => void;
  onChanged: () => void;
}) {
  const { forecast, now, air, places } = page;
  // Another place starts these two over.
  const where = page.device?.name ?? page.device?.zone ?? page.town;
  return (
    <>
      <div className="weather-parts">
        {forecast && (
          <RainAndWind key={`rain ${where}`} forecast={forecast} now={now} zone={zone} />
        )}
        {forecast && <DaysCard days={forecast.days} zone={zone} onDay={onDay} />}
        <RadarCard key={`radar ${where}`} zone={zone} />
        <div className="weather-column">
          <AirCard air={air} zone={zone} />
          <SkyCard forecast={forecast} zone={zone} />
        </div>
        <PlacesCards places={places} zone={zone} onChanged={onChanged} />
      </div>
      <Sources page={page} onChanged={onChanged} />
    </>
  );
});

/** The hour at the line, in words and numbers. */
function Said({
  forecast,
  now,
  hour,
  zone,
  onNow,
}: {
  forecast: Forecast | null;
  now: WeatherNow | null;
  hour: number;
  zone: string | undefined;
  onNow: () => void;
}) {
  const ahead = forecast?.hours[Math.min(hour, forecast.hours.length - 1)];
  const said = hour === 0 ? (now ?? ahead) : ahead;
  if (!said) return null;
  const when =
    hour > 0 && ahead
      ? `${dayName(dayOf(ahead.at, zone), zone)}, ${clockOf(ahead.at, zone)}`
      : now
        ? "Now"
        : "This hour";
  // Without a forecast nobody has said when the sun sets, so the clock has to do.
  const clock = new Date().getHours();
  const light = ahead?.light ?? (clock >= 7 && clock < 19);
  const gusty = said.wind >= 8 || isWindy(said);
  return (
    <div className="weather-said">
      <p className="weather-when">
        {when}
        {hour > 0 && (
          <button type="button" onClick={onNow}>
            Back to now
          </button>
        )}
      </p>
      <p className="weather-big">
        <WeatherMark sky={said} light={light} size={34} />
        {hourWords(said)}
      </p>
      <p className="weather-more">
        {said.feelsLike !== said.temperature && `Feels like ${said.feelsLike}°. `}
        {isCalm(said) ? (
          "Calm. "
        ) : (
          <>
            Wind{" "}
            {said.from != null && (
              <>
                from the {pointOf(said.from)} <WindArrow from={said.from} />{" "}
              </>
            )}
            at {said.wind} mph{gusty && `, gusts ${said.gusts}`}.{" "}
          </>
        )}
        {ahead?.chance != null &&
          `${ahead.chance}% chance of ${said.kind === "snow" ? "snow" : "rain"}.`}
      </p>
    </div>
  );
}

/** Says how old the forecast is, once that matters. */
function Age({ forecast, zone }: { forecast: Forecast; zone: string | undefined }) {
  if (Date.now() - Date.parse(forecast.at) < FORECAST_OLD_MS) return null;
  return (
    <p className="muted small">
      This forecast is from {clockOf(forecast.at, zone)}. Cody couldn't get a newer one.
    </p>
  );
}
