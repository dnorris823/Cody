import { type FormEvent, useState } from "react";
import { CREDITS, type Town, type WeatherAnswer } from "../../shared/weather.ts";
import { api } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { findTowns, saveTown } from "../lib/weather.ts";

const inFull = (town: Town) => [town.name, town.region].filter(Boolean).join(", ");

/** The town whose weather Cody shows and says. One for the whole family. */
export function TownSetting() {
  const { data } = useLoad(() => api<WeatherAnswer>("/weather"));
  const [saved, setSaved] = useState<string | null>();
  const [text, setText] = useState<string | null>(null);
  const [found, setFound] = useState<Town[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const town = saved === undefined ? data?.town : saved;
  if (town === undefined) return null;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
    setBusy(false);
  };
  const choose = (pick: Town | null) =>
    run(async () => {
      setSaved(await saveTown(pick));
      setText(null);
      setFound(null);
    });
  const search = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => setFound(await findTowns(text ?? "")));
  };

  return (
    <div className="look-part look-town">
      <div className="look-appearance">
        <strong>Town for the weather</strong>
        {text === null && (
          <span className="look-town-now">
            {town ?? "None"}
            <button type="button" className="today-link" onClick={() => setText("")}>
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
      {text !== null && (
        <form className="look-town-find" onSubmit={search}>
          <input
            // biome-ignore lint/a11y/noAutofocus: the person just asked for this box
            autoFocus
            type="text"
            aria-label="Town or ZIP code"
            placeholder="Town or ZIP code"
            autoComplete="off"
            maxLength={80}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setFound(null);
            }}
          />
          <button type="submit" className="primary" disabled={busy || text.trim().length < 2}>
            Find
          </button>
          <button type="button" onClick={() => setText(null)}>
            Cancel
          </button>
        </form>
      )}
      {text !== null && found && (
        <ul className="look-town-list">
          {found.map((one) => (
            <li key={`${one.latitude} ${one.longitude} ${one.name}`}>
              <button type="button" disabled={busy} onClick={() => void choose(one)}>
                {inFull(one)}
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="muted small">No town with that name.</li>}
        </ul>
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
