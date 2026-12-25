import { clockOf, SOURCES, type Warning, type Warnings } from "../../shared/forecast.ts";
import { momentWords } from "./words.ts";

/** The service breaks its lines for old teletypes. Only those breaks go. No word changes. */
const flowing = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((part) => part.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);

function One({ warning, zone }: { warning: Warning; zone: string | undefined }) {
  const begun = Date.parse(warning.starts) <= Date.now();
  const text = flowing(`${warning.description}\n\n${warning.instruction ?? ""}`);
  return (
    <section
      className={`weather-warning ${["Extreme", "Severe"].includes(warning.severity) ? "grave" : ""}`}
    >
      <h2>{warning.event}</h2>
      <p>
        {begun
          ? `Now, until ${momentWords(warning.ends, zone)}.`
          : `From ${momentWords(warning.starts, zone)} to ${momentWords(warning.ends, zone)}.`}
      </p>
      <details>
        <summary>What it says</summary>
        <p>
          <strong>{warning.headline}</strong>
        </p>
        {text.map((part) => (
          <p key={part}>{part}</p>
        ))}
      </details>
      <a href={warning.url} target="_blank" rel="noreferrer">
        Read it on weather.gov
      </a>
    </section>
  );
}

const Service = () => (
  <a href={SOURCES.warnings.url} target="_blank" rel="noreferrer">
    {SOURCES.warnings.text}
  </a>
);

/** What the National Weather Service warns about, or that Cody couldn't check. */
export function WarningCards({ warnings, zone }: { warnings: Warnings; zone: string | undefined }) {
  const { state, list, at } = warnings;
  if (state !== "unknown" && !list.length) return null;
  return (
    <div className="weather-warnings">
      {state === "unknown" && (
        <p className="weather-unchecked">
          Cody couldn't check for official warnings
          {at && ` since ${clockOf(at, zone)}`}. There may be one. Look at the <Service />.
          {list.length > 0 && " This is what it knew before:"}
        </p>
      )}
      {list.map((warning) => (
        <One key={warning.id} warning={warning} zone={zone} />
      ))}
    </div>
  );
}

/** One quiet line, only after a check that found nothing. */
export function NoWarnings({ warnings, zone }: { warnings: Warnings; zone: string | undefined }) {
  const { state, list, at } = warnings;
  if (state === "elsewhere") {
    return (
      <p className="muted small">
        Cody has official warnings only for the United States. It can't check them for this place.
      </p>
    );
  }
  if (state !== "checked" || list.length || !at) return null;
  return (
    <p className="muted small">
      No warnings from the <Service />. Checked at {clockOf(at, zone)}.
    </p>
  );
}
