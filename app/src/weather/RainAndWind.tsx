// One card for rain, snow and wind. A choice of what, a choice of how far, and one chart for all
// of it. What falls or blows first is what it opens with.

import { memo, useMemo, useState } from "react";
import { addDays } from "../../shared/calendarDates.ts";
import { type Forecast, inches } from "../../shared/forecast.ts";
import { besideNormal, PAST_DAYS, type RainSoFar, type RainTotal } from "../../shared/rainSoFar.ts";
import type { WeatherNow } from "../../shared/weather.ts";
import { Columns } from "../components/charts/Columns.tsx";
import { Toggle } from "../components/charts/Toggle.tsx";
import { Card } from "../components/ui.tsx";
import { axisTicks } from "../lib/charts.ts";
import { useLoad } from "../lib/useLoad.ts";
import { askRain } from "../lib/weather.ts";
import { WindArrow } from "./Arrow.tsx";
import {
  choices,
  opensWith,
  type Span,
  spansFor,
  viewOf,
  WHAT_NAMES,
  type What,
} from "./fallCharts.ts";
import { dateWords } from "./words.ts";

const SPAN_NAMES: Record<Span, string> = {
  soon: "Next hours",
  today: "Today",
  days: "7 days",
  past: "So far",
};

export const RainAndWind = memo(function RainAndWind({
  forecast,
  now,
  zone,
}: {
  forecast: Forecast;
  now: WeatherNow | null;
  zone: string | undefined;
}) {
  const opens = useMemo(() => opensWith(forecast, zone), [forecast, zone]);
  const [chosen, setChosen] = useState<{ what: What; span: Span } | null>(null);
  const whats = choices(forecast, zone);
  const wanted = chosen ?? opens;
  const what = whats.includes(wanted.what) ? wanted.what : "rain";
  const spans = spansFor(what, forecast);
  const span = spans.includes(wanted.span) ? wanted.span : "today";
  const [picked, setPicked] = useState<string | null>(null);
  const choose = (next: { what: What; span: Span }) => {
    setChosen(next);
    setPicked(null);
  };
  const view = useMemo(
    () => (span === "past" ? null : viewOf(what, span, forecast, now, zone)),
    [what, span, forecast, now, zone],
  );
  return (
    <Card title={whats.includes("snow") ? "Rain, snow and wind" : "Rain and wind"}>
      <div className="rain-wind">
        <div className="fall-choices">
          <Toggle
            label="Rain, snow or wind"
            options={whats.map((w) => [w, WHAT_NAMES[w]] as const)}
            value={what}
            onChange={(next) => choose({ what: next, span })}
          />
          <Toggle
            label="How far"
            options={spans.map((s) => [s, SPAN_NAMES[s]] as const)}
            value={span}
            onChange={(next) => choose({ what, span: next })}
          />
        </div>
        {view ? (
          <>
            <p className="fall-says">{view.says}</p>
            {view.columns.length > 0 && (
              <Columns
                key={`${what} ${span}`}
                label={`${WHAT_NAMES[what]}, ${SPAN_NAMES[span].toLowerCase()}`}
                columns={view.columns.map(({ from, note, ...column }) => ({
                  ...column,
                  note: from != null ? <WindArrow from={from} /> : note,
                }))}
                ticks={view.ticks}
                format={view.format}
                picked={picked}
                onPick={(key) => setPicked(key === picked ? null : key)}
                summary={view.hint}
                head={["When", WHAT_NAMES[what]]}
              />
            )}
          </>
        ) : (
          <SoFar />
        )}
      </div>
    </Card>
  );
});

const REFRESH_MS = 30 * 60_000;
const ROWS: Record<RainTotal["span"], string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  season: "Since October 1",
};

/** What has fallen, next to what is normal there. It asks only once it is open. */
function SoFar() {
  const { data, error, loading } = useLoad(askRain, { refreshMs: REFRESH_MS });
  const [picked, setPicked] = useState<string | null>(null);
  const rain = data?.rain;
  if (!rain) {
    return (
      <p className="fall-says">
        {loading && !error ? "Adding it up…" : "Cody couldn't get the rain so far."}
      </p>
    );
  }
  const season = rain.totals.find((t) => t.span === "season");
  const beside = season && besideNormal(season);
  const normals = rain.totals.some((t) => t.normal !== null);
  return (
    <>
      {beside && <p className="fall-says">Since October 1 it is {beside}.</p>}
      <table className="fall-totals">
        <thead>
          <tr>
            <td />
            <th scope="col">Fell</th>
            {normals && <th scope="col">Normal by now</th>}
          </tr>
        </thead>
        <tbody>
          {rain.totals.map((t) => (
            <tr key={t.span}>
              <th scope="row">{ROWS[t.span]}</th>
              <td>{t.fell === null ? "unknown" : (inches(t.fell) ?? "none")}</td>
              {normals && <td>{t.normal === null ? "" : (inches(t.normal) ?? "none")}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <LastDays rain={rain} picked={picked} onPick={setPicked} />
      <p className="muted small">
        Rain and melted snow. These are estimates from weather models, not a rain gauge: ERA5 from
        Copernicus, and Open-Meteo's forecast for about the last six days. Normal is the average of
        1991 to 2020 in ERA5.
      </p>
    </>
  );
}

function LastDays({
  rain,
  picked,
  onPick,
}: {
  rain: RainSoFar;
  picked: string | null;
  onPick: (key: string | null) => void;
}) {
  const fell = new Map(rain.days.map((d) => [d.date, d.rain]));
  const dates = Array.from({ length: PAST_DAYS }, (_, n) => addDays(rain.today, n - PAST_DAYS + 1));
  const top = Math.max(0.1, ...fell.values());
  return (
    <Columns
      label="Rain in the last two weeks"
      columns={dates.map((date, n) => {
        const value = fell.get(date);
        const name =
          date === rain.today ? "Today" : dateWords(Date.parse(`${date}T12:00:00Z`), "UTC");
        return {
          key: date,
          value: value ?? 0,
          name,
          says: value === undefined ? "unknown" : (inches(value) ?? "none"),
          tick: (PAST_DAYS - 1 - n) % 4 === 0 ? String(Number(date.slice(8))) : undefined,
        };
      })}
      ticks={axisTicks(top)}
      format={String}
      picked={picked}
      onPick={(key) => onPick(key === picked ? null : key)}
      summary="Inches on each of the last 14 days."
      head={["Day", "Rain"]}
    />
  );
}
