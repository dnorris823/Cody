import { useEffect, useState } from "react";
import {
  clockOf,
  dayOf,
  feet,
  kindWord,
  MOST_PLACES,
  type PlaceAhead,
  type PlaceFound,
  type PlaceKind,
} from "../../shared/forecast.ts";
import { Icon } from "../components/Icon.tsx";
import { PlaceSearch } from "../components/PlaceSearch.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Card } from "../components/ui.tsx";
import { WeatherMark } from "../components/WeatherMark.tsx";
import { addPlace, findPlaces, removePlace } from "../lib/weather.ts";
import { dayName } from "./words.ts";

function Mountain({ place }: { place: PlaceAhead & { kind: "mountain" } }) {
  const height = place.elevation === null ? "" : feet(place.elevation);
  return (
    <Card title={place.name} aside={<span className="muted small">{height}</span>}>
      {place.days ? (
        <ul className="weather-place">
          {place.days.slice(0, 3).map((day) => (
            <li key={day.date}>
              <b>{dayName(day.date, place.zone)}</b>
              <WeatherMark sky={{ ...day, wind: 0 }} size={22} />
              <span>
                {kindWord({ ...day, wind: 0 })}, {day.low}° to {day.high}°
                {day.snow >= 0.1 && `, ${day.snow.toFixed(1)} in of new snow`}
                <small>
                  {day.snowLevel && `${level(day.snowLevel)} `}Gusts {day.gusts} mph.
                </small>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="weather-gone">Cody couldn't get the weather up there.</p>
      )}
    </Card>
  );
}
function level({ low, high }: { low: number; high: number }): string {
  if (high === 0) return "Snow level at the lowest land.";
  if (low === high) return `Snow level ${feet(low)}.`;
  return `Snow level ${low === 0 ? "sea level" : feet(low)} to ${feet(high)}.`;
}

function Water({ place }: { place: PlaceAhead & { kind: "water" } }) {
  const tides = place.tides?.slice(0, 5) ?? [];
  const days = [...new Set(tides.map((t) => dayOf(t.at, place.zone)))];
  return (
    <Card title={place.name} aside={<span className="muted small">Tides</span>}>
      {tides.length ? (
        <ul className="weather-place">
          {days.map((date) => (
            <li key={date}>
              <b>{dayName(date, place.zone)}</b>
              <span className="weather-tides">
                {tides
                  .filter((t) => dayOf(t.at, place.zone) === date)
                  .map((t) => (
                    <span key={t.at}>
                      {t.high ? "High" : "Low"} {clockOf(t.at, place.zone)}, {t.height.toFixed(1)}{" "}
                      ft
                    </span>
                  ))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="weather-gone">Cody couldn't get the tides.</p>
      )}
    </Card>
  );
}

/** The mountains and the tides the family picked, and the button to change them. */
export function PlacesCards({
  places,
  zone,
  onChanged,
}: {
  places: PlaceAhead[];
  zone: string | undefined;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const away = places.some((p) => p.zone !== zone);
  return (
    <div className="weather-column weather-places">
      {places.map((place) =>
        place.kind === "mountain" ? (
          <Mountain key={place.id} place={place} />
        ) : (
          <Water key={place.id} place={place} />
        ),
      )}
      {places.some((p) => p.kind === "mountain") && (
        <p className="muted small">
          The snow level is an estimate, 1,000 feet under the height where it freezes.
        </p>
      )}
      {places.some((p) => p.kind === "water") && (
        <p className="muted small">
          Tides are predictions, over the mean lower low water of the chart. Wind and storms change
          them.{away && " Each place has its own local time."}
        </p>
      )}
      <button type="button" className="secondary" onClick={() => setOpen(true)}>
        {places.length === 0 && <Icon name="plus" size={18} />}
        {places.length ? "Change the places" : "Add mountains and tides"}
      </button>
      {open && (
        <Sheet title="Mountains and tides" onClose={() => setOpen(false)} side>
          <PlacesSheet places={places} onChanged={onChanged} />
        </Sheet>
      )}
    </div>
  );
}

const nameOf = (place: PlaceFound) =>
  [place.name, place.region, place.elevation && feet(place.elevation)].filter(Boolean).join(", ");

function PlacesSheet({ places, onChanged }: { places: PlaceAhead[]; onChanged: () => void }) {
  const [kind, setKind] = useState<PlaceKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [near, setNear] = useState<PlaceFound[] | null>(null);
  // The closest tide stations, before anybody has typed.
  useEffect(() => {
    if (kind !== "water") return;
    findPlaces("water", "").then(setNear, () => setNear(null));
  }, [kind]);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      setKind(null);
      onChanged();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
    setBusy(false);
  };
  return (
    <div className="stack">
      {places.length > 0 && (
        <ul className="weather-picked">
          {places.map((place) => (
            <li key={place.id}>
              <span>
                {place.name}
                <small className="muted">{place.kind === "water" ? "Tides" : "Mountain"}</small>
              </span>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                aria-label={`Remove ${place.name}`}
                onClick={() => void run(() => removePlace(place.id))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {places.length >= MOST_PLACES ? (
        <p className="muted small">That is as many as the page has room for.</p>
      ) : (
        <fieldset className="segmented">
          <legend className="sr-only">What to add</legend>
          <button
            type="button"
            aria-pressed={kind === "mountain"}
            onClick={() => setKind("mountain")}
          >
            Add a mountain
          </button>
          <button type="button" aria-pressed={kind === "water"} onClick={() => setKind("water")}>
            Add tides
          </button>
        </fieldset>
      )}
      {kind && (
        <PlaceSearch
          key={kind}
          label={kind === "mountain" ? "Mountain, pass or ski area" : "Beach, bay or harbor"}
          nothing={
            kind === "mountain" ? "Nothing with that name." : "No tide station with that name."
          }
          find={(text) => findPlaces(kind, text)}
          nameOf={nameOf}
          onPick={(place) => void run(() => addPlace(place))}
          busy={busy}
          start={kind === "water" ? near : null}
        />
      )}
      {problem && (
        <p className="error small" role="alert">
          {problem}
        </p>
      )}
      <p className="muted small">
        For everyone in the family. What you type goes to the search service, and never who asks.
        Cody asks about the area around each place.
      </p>
    </div>
  );
}
