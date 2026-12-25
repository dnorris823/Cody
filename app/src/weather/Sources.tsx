import { useState } from "react";
import { SOURCES, type WeatherPage } from "../../shared/forecast.ts";
import { CREDITS } from "../../shared/weather.ts";
import { Sheet } from "../components/Sheet.tsx";
import { TownSetting } from "../themes/TownSetting.tsx";

const Out = ({ to }: { to: { text: string; url: string } }) => (
  <a href={to.url} target="_blank" rel="noreferrer">
    {to.text}
  </a>
);

/** Whose numbers these are, as each service asks, and the town they are for. */
export function Sources({ page, onChanged }: { page: WeatherPage; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <footer className="weather-sources muted small">
      <p>
        For {page.town}.{" "}
        <button type="button" className="today-link" onClick={() => setOpen(true)}>
          Change the town
        </button>
      </p>
      <p>
        <Out to={CREDITS.weather} />, <Out to={CREDITS.license} />. Air quality from the{" "}
        <Out to={SOURCES.air} />, through Open-Meteo.com. Warnings from the{" "}
        <Out to={SOURCES.warnings} />.
        {page.places.some((p) => p.kind === "water") && (
          <>
            {" "}
            Tides from <Out to={SOURCES.tides} />.
          </>
        )}{" "}
        Cody is no safety service. In danger, follow the official warnings.
      </p>
      {open && (
        <Sheet title="Town" onClose={() => setOpen(false)}>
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
