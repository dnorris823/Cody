import { type DayAhead, kindWord } from "../../shared/forecast.ts";
import { Card } from "../components/ui.tsx";
import { WeatherMark } from "../components/WeatherMark.tsx";
import { dayName } from "./words.ts";

/** The seven days. A tap on one brings its midday to the line, and to the picture. */
export function DaysCard({
  days,
  zone,
  onDay,
}: {
  days: DayAhead[];
  zone: string | undefined;
  onDay: (date: string) => void;
}) {
  const low = Math.min(...days.map((d) => d.low));
  const span = Math.max(1, Math.max(...days.map((d) => d.high)) - low);
  return (
    <Card title="The next seven days">
      <ul className="weather-days">
        {days.map((day, n) => {
          // How much falls is on the card of rain, snow and wind.
          const chance = day.chance !== null && day.chance >= 10;
          return (
            <li key={day.date}>
              <button type="button" onClick={() => onDay(day.date)}>
                <b>{n === 0 ? "Rest of today" : dayName(day.date, zone)}</b>
                <WeatherMark sky={day} size={24} />
                <span className="weather-day-words">
                  {kindWord(day)}
                  {chance && (
                    <small>
                      {day.chance}%<span className="sr-only"> chance</span>
                    </small>
                  )}
                </span>
                <span className="weather-low">
                  <span className="sr-only">low </span>
                  {day.low}°
                </span>
                <i
                  className="weather-span"
                  style={{
                    background: `linear-gradient(90deg, transparent ${((day.low - low) / span) * 100}%, var(--accent) 0 ${((day.high - low) / span) * 100}%, transparent 0) var(--surface-sunk)`,
                  }}
                />
                <span className="weather-high">
                  <span className="sr-only">high </span>
                  {day.high}°
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
