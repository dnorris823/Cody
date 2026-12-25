import { useState } from "react";
import { CREDITS, type Town, type WeatherAnswer } from "../../shared/weather.ts";
import { PlaceSearch } from "../components/PlaceSearch.tsx";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { findTowns, saveTown } from "../lib/weather.ts";

const inFull = (town: Town) => [town.name, town.region].filter(Boolean).join(", ");

/** The town whose weather Cody shows and says. One for the whole family. */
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
        <strong>Town for the weather</strong>
        {!looking && (
          <span className="look-town-now">
            {town ?? "None"}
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
      <p className="muted small look-note">
        For everyone in the family. Cody asks Open-Meteo about the area around the town, and never
        where your phone is. {CREDITS.weather.text.replace("Open-Meteo.com", "")}
        <Credit of="weather" />, <Credit of="license" />. Towns by <Credit of="towns" />.
      </p>
    </div>
  );
}

const Credit = ({ of }: { of: keyof typeof CREDITS }) => (
  <a href={CREDITS[of].url} target="_blank" rel="noreferrer">
    {CREDITS[of].text.replace("Weather data by ", "")}
  </a>
);
