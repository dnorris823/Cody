import { useState } from "react";
import { SOURCES, type WeatherPage } from "../../shared/forecast.ts";
import { CREDITS } from "../../shared/weather.ts";
import { Sheet } from "../components/Sheet.tsx";
import { useDevice } from "../lib/devicePlace.ts";
import { TownSetting } from "../themes/TownSetting.tsx";
import { placeWords } from "./deviceWords.ts";

const Out = ({ to }: { to: { text: string; url: string } }) => (
  <a href={to.url} target="_blank" rel="noreferrer">
    {to.text}
  </a>
);

/** Whose numbers these are, as each service asks, and the place they are for. */
export function Sources({ page, onChanged }: { page: WeatherPage; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const device = useDevice();
  return (
    <footer className="weather-sources muted small">
      <p>
        {page.device ? placeWords(page, device) : `For ${page.town}`}.{" "}
        <button type="button" className="today-link" onClick={() => setOpen(true)}>
          Change the place
        </button>
      </p>
      <p>
        <Out to={CREDITS.weather} />, <Out to={CREDITS.license} />. Air quality from the{" "}
        <Out to={SOURCES.air} />, through Open-Meteo.com. Warnings from the{" "}
        <Out to={SOURCES.warnings} />, and so is the radar. Rain so far from{" "}
        <Out to={SOURCES.past} />, through Open-Meteo.com. The radar's map is{" "}
        <Out to={SOURCES.map} />.
        {page.places.some((p) => p.kind === "water") && (
          <>
            {" "}
            Tides from <Out to={SOURCES.tides} />.
          </>
        )}{" "}
        Cody is no safety service. In danger, follow the official warnings.
      </p>
      {open && (
        <Sheet title="Place for the weather" onClose={() => setOpen(false)}>
          <TownSetting
            onSaved={() => {
              setOpen(false);
              onChanged();
            }}
          />
        </Sheet>
      )}
    </footer>
  );
}
