// Every earlier brief of the person who looks, by month, with a search.

import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  BRIEF_SEARCH_MAX,
  type BriefLine,
  type BriefMonth,
  type PastBriefs,
} from "../../shared/briefs.ts";
import { monthYear } from "../../shared/costs.ts";
import { Icon } from "../components/Icon.tsx";
import { Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api, send } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { shortParts } from "../today/words.ts";
import "../brief/read.css";

const BACK = { to: "/brief", label: "Your brief" };
const TYPING_MS = 300;

export function PastBriefsPage() {
  const [typed, setTyped] = useState("");
  const [text, setText] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setText(typed.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const { data: months, error } = useLoad(() => api<BriefMonth[]>("/briefs/months"));
  return (
    <Page title="Earlier briefs" back={BACK}>
      <div className="past-briefs">
        <div className="past-find">
          <Icon name="search" size={20} />
          <input
            type="text"
            enterKeyHint="search"
            value={typed}
            maxLength={BRIEF_SEARCH_MAX}
            placeholder="Search your briefs"
            aria-label="Search your briefs"
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <ErrorNote error={error} />
        {text ? (
          <Lines
            key={text}
            none="No brief has those words."
            ask={(before) => send<PastBriefs>("POST", "/briefs/search", { text, before })}
          />
        ) : (
          months?.map(({ month, briefs }, n) => (
            <Month key={month} month={month} briefs={briefs} open={n === 0} />
          ))
        )}
        {months?.length === 0 && !text && <Empty>Cody hasn't written you a brief yet.</Empty>}
      </div>
    </Page>
  );
}

/** One month. It asks for its briefs when somebody opens it. */
function Month({ month, briefs, open }: BriefMonth & { open: boolean }) {
  const [shown, setShown] = useState(open);
  return (
    <section className="past-month">
      <h2>
        <button type="button" aria-expanded={shown} onClick={() => setShown(!shown)}>
          {monthYear(month)}
          <small>{briefs === 1 ? "1 brief" : `${briefs} briefs`}</small>
          <Icon name="down" />
        </button>
      </h2>
      {shown && (
        <Lines
          ask={(before) =>
            api<PastBriefs>(`/briefs/months/${month}${before === null ? "" : `?before=${before}`}`)
          }
        />
      )}
    </section>
  );
}

function Lines({
  ask,
  none,
}: {
  ask: (before: number | null) => Promise<PastBriefs>;
  none?: string;
}) {
  const [lines, setLines] = useState<BriefLine[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [state, setState] = useState<"busy" | "here">("busy");
  const [error, setError] = useState<string | null>(null);
  const more = async (before: number | null, gone: () => boolean = () => false) => {
    setState("busy");
    setError(null);
    try {
      const part = await ask(before);
      if (gone()) return;
      setLines((all) => (before === null ? part.lines : [...all, ...part.lines]));
      setNext(part.next);
    } catch (e) {
      if (!gone()) setError(e instanceof Error ? e.message : String(e));
    }
    if (!gone()) setState("here");
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new list is a new component.
  useEffect(() => {
    let over = false;
    void more(null, () => over);
    return () => {
      over = true;
    };
  }, []);
  return (
    <>
      <ul className="past-lines" aria-busy={state === "busy"}>
        {lines.map((line) => {
          const { weekday, date } = shortParts(line.forDate);
          return (
            <li key={line.id}>
              <Link to={`/brief/${line.id}`}>
                <b>
                  {weekday} {date}
                </b>
                <span>
                  {line.kind === "weekly" && <em>Weekly. </em>}
                  {line.words}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div role="status">
        {none && state === "here" && !error && lines.length === 0 && (
          <p className="muted">{none}</p>
        )}
      </div>
      <ErrorNote error={error} />
      {next !== null && (
        <button
          type="button"
          className="ghost"
          disabled={state === "busy"}
          onClick={() => void more(next)}
        >
          Show more
        </button>
      )}
    </>
  );
}
