import { useState } from "react";
import { CREDITS, type Town, type WeatherAnswer } from "../../shared/weather.ts";
import { PlaceSearch } from "../components/PlaceSearch.tsx";
import { api } from "../lib/api.ts";
import { look, turnOff, turnOn, useDevice } from "../lib/devicePlace.ts";
import { useLoad } from "../lib/useLoad.ts";
import { findTowns, saveTown, useWeatherPlace } from "../lib/weather.ts";
import { settingWords, troubleWords } from "../weather/deviceWords.ts";

const inFull = (town: Town) => [town.name, town.region].filter(Boolean).join(", ");

/** The place whose weather Cody shows: one town for the family, or where this device is. */
export function TownSetting({ onSaved }: { onSaved?: () => void }) {
  const { data } = useLoad(() => api<WeatherAnswer>("/weather"));
  const [saved, setSaved] = useState<string | null>();
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const town = saved === undefined ? data?.town : saved;
  if (town === undefined) return null;

  const choose = async (pick: Town | null) => {
    setBusy(true);
    setProblem(null);
    try {
      setSaved(await saveTown(pick));
      setLooking(false);
      onSaved?.();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
    setBusy(false);
  };

  return (
    <div className="look-part look-town">
      <div className="look-appearance">
        <strong>Weather for everyone</strong>
        {!looking && (
          <span className="look-town-now">
            {town ?? "No town"}
            <button type="button" className="today-link" onClick={() => setLooking(true)}>
              {town ? "Change" : "Pick a town"}
            </button>
            {town && (
              <button
                type="button"
                className="today-link"
                disabled={busy}
                onClick={() => void choose(null)}
              >
                Turn off
              </button>
            )}
          </span>
        )}
      </div>
      {looking && (
        <PlaceSearch
          label="Town or ZIP code"
          nothing="No town with that name."
          find={findTowns}
          nameOf={inFull}
          onPick={(one) => void choose(one)}
          busy={busy}
          onCancel={() => setLooking(false)}
        />
      )}
      {problem && (
        <p className="error small" role="alert">
          {problem}
        </p>
      )}
      <DeviceSetting town={town} />
      <p className="muted small look-note">
        Cody asks Open-Meteo about an area a mile or so wide, and never says who asks.{" "}
        {CREDITS.weather.text.replace("Open-Meteo.com", "")}
        <Credit of="weather" />, <Credit of="license" />. Towns by <Credit of="towns" />.
      </p>
    </div>
  );
}

const USE = "Use this device's location";

/** The weather on this one phone or computer follows it. Nobody else sees that. */
function DeviceSetting({ town }: { town: string | null }) {
  const device = useDevice();
  const place = useWeatherPlace();
  const { on, looking, trouble } = device;
  const found = on && place?.device ? settingWords(place, device) : null;
  return (
    <>
      <div className="look-appearance">
        <strong>Weather on this device</strong>
        <span className="look-town-now">
          {on && (looking ? "Looking…" : (found ?? (town ? "The family's town" : "No place yet")))}
          {!on && (
            <button type="button" className="today-link" onClick={turnOn}>
              {USE}
            </button>
          )}
          {on && !looking && (
            <button type="button" className="today-link" onClick={() => void look(true)}>
              Look again
            </button>
          )}
          {on && (
            <button type="button" className="today-link" onClick={turnOff}>
              Turn off
            </button>
          )}
        </span>
      </div>
      {trouble && !looking && (
        <p className="error small look-note" role="alert">
          {troubleWords(trouble, on ? "Look again" : USE)}
        </p>
      )}
      <p className="muted small look-note">
        {on
          ? "Only this device has it. It looks again while Cody is open, not when it's closed."
          : "The town is for the whole family. This is for you, on this device alone."}
      </p>
    </>
  );
}

const Credit = ({ of }: { of: keyof typeof CREDITS }) => (
  <a href={CREDITS[of].url} target="_blank" rel="noreferrer">
    {CREDITS[of].text.replace("Weather data by ", "")}
  </a>
);
