// Reading a brief: the newest one, or one by its address at /brief/:id. Changing how they are
// made is at /brief/settings, and all the earlier ones are at /brief/all.

import { type ReactNode, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { longDate } from "../../shared/briefBlocks.ts";
import { BRIEF_NAME, type BriefLine, type BriefReading } from "../../shared/briefs.ts";
import { type Brief, type BriefKind, type BriefSlot, weekdayName } from "../../shared/types.ts";
import { BriefText } from "../brief/BriefText.tsx";
import type { Mode } from "../brief/Cards.tsx";
import { hasDraft } from "../brief/draft.ts";
import { useSlow } from "../brief/useSlow.ts";
import { clock } from "../brief/words.ts";
import { Icon } from "../components/Icon.tsx";
import { PageBox, PageHead, useRoomy } from "../components/PageFrame.tsx";
import { CodyButton, ErrorNote } from "../components/ui.tsx";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { Evening } from "../today/Frame.tsx";
import { shortParts } from "../today/words.ts";

/** At midnight today's brief becomes yesterday's, and the next one can come at any time. */
const REFRESH_MS = 60_000;

const settingsOf = (kind: BriefKind) => `/brief/settings${kind === "weekly" ? "?weekly" : ""}`;

export function BriefPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const asked = params.has("weekly") ? "weekly" : params.has("morning") ? "morning" : null;
  const path = id
    ? `/briefs/read/${encodeURIComponent(id)}`
    : `/briefs/read${asked ? `?kind=${asked}` : ""}`;
  const { data: answer, error } = useLoad(
    async () => ({ path, reading: await api<BriefReading>(path) }),
    { refreshMs: REFRESH_MS, key: path },
  );
  // The brief from the last address must not stand under this one.
  const data = answer?.path === path ? answer.reading : undefined;
  const kind = data?.kind ?? asked ?? answer?.reading.kind ?? "morning";
  const tab = (value: BriefKind, label: string) => (
    <button
      type="button"
      aria-pressed={kind === value}
      onClick={() => navigate(`/brief?${value}`, { replace: !id })}
    >
      {label}
    </button>
  );
  return (
    <PageBox name="brief-read">
      <PageHead
        title="Your brief"
        actions={
          <>
            <fieldset className="segmented" aria-label="Which brief">
              {tab("morning", "Morning")}
              {tab("weekly", "Weekly")}
            </fieldset>
            <Link className="secondary" to={settingsOf(kind)}>
              Customize
            </Link>
          </>
        }
      />
      <div className="page-body">
        {!data && <ErrorNote error={error} />}
        {data && <Reading data={data} byAddress={id !== undefined} />}
      </div>
    </PageBox>
  );
}

function Reading({ data, byAddress }: { data: BriefReading; byAddress: boolean }) {
  const roomy = useRoomy();
  const { brief, kind, recent, current } = data;
  const earlier = <Earlier lines={recent} shown={brief?.id ?? null} words={roomy} />;
  const whole = (mode: Mode) =>
    brief && <BriefText brief={brief} mode={mode} date={brief.forDate} />;
  return (
    <div className="brief-reading">
      <div className="brief-main">
        <Unsaved />
        {!roomy && recent.length > 0 && earlier}
        {!byAddress && <Waiting data={data} />}
        {brief && (
          <article key={brief.id} aria-label={`Your ${BRIEF_NAME[brief.kind]}`}>
            <When brief={brief} current={current} />
            {/* Today's cards need the evening. Without it they show what they said this morning. */}
            {current ? <Evening waiting={whole("still")}>{whole("live")}</Evening> : whole("past")}
          </article>
        )}
      </div>
      {roomy && (
        <aside className="brief-earlier">
          <h2>{kind === "weekly" ? "The last weeks" : "The last days"}</h2>
          {recent.length > 0 ? earlier : <p className="muted">They will be here.</p>}
        </aside>
      )}
    </div>
  );
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** The day it is for, before anything else, and that an older one is older. */
function When({ brief, current }: { brief: Brief; current: boolean }) {
  const day = longDate(brief.forDate);
  return (
    <header className="brief-when-for">
      <h2>
        <time dateTime={brief.forDate}>
          {brief.kind === "weekly" ? `The week from ${day}` : day}
        </time>
      </h2>
      <p className="muted small">
        {current
          ? `Cody wrote this at ${timeOf(brief.createdAt)}.`
          : brief.blocks
            ? "An earlier brief. Its cards say what they said then."
            : "An earlier brief."}
      </p>
    </header>
  );
}

/** Changes on the settings page that nobody saved, for either brief. */
function Unsaved() {
  const { me } = useSession();
  const kinds = (["morning", "weekly"] as const).filter((k) => hasDraft(me.id, k));
  const [first] = kinds;
  if (!first) return null;
  return (
    <p className="brief-unsaved">
      You changed how your {kinds.map((k) => BRIEF_NAME[k]).join(" and your ")}{" "}
      {kinds.length > 1 ? "work" : "works"}, and didn't save it.{" "}
      <Link to={settingsOf(first)}>Go on</Link>
    </p>
  );
}

function arrives(kind: BriefKind, { weekday, time }: Pick<BriefSlot, "weekday" | "time">): string {
  const day = weekday === null ? "" : `on ${weekdayName(weekday)} `;
  return `Your next ${BRIEF_NAME[kind]} comes ${day}at ${clock(time)}.`;
}

/** Why there is no brief for now, or the button that writes one. Nothing when it is there. */
function Waiting({ data: { enabled, slots, kind, current, brief } }: { data: BriefReading }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slow = useSlow(busy);
  const slot = slots[kind];
  const name = BRIEF_NAME[kind];

  async function ask() {
    setBusy(true);
    setError(null);
    try {
      await send("POST", `/briefs/${kind}`);
      notifyChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const change = <Link to={settingsOf(kind)}>Turn it on</Link>;
  let says: ReactNode = null;
  if (!enabled) {
    says = "Cody can't write briefs until somebody gives it an Anthropic API key.";
  } else if (slot.mode === "off") {
    says = (
      <>
        Your {name} is off. {change}
      </>
    );
  } else if (slot.mode === "on-demand") {
    says = slot.canAsk
      ? current
        ? "Things changed since?"
        : `Your ${name} comes only when you ask.`
      : "That's enough briefs for today. You can ask again tomorrow.";
  } else if (!current) says = arrives(kind, slot);
  if (says === null) return null;
  const label = busy ? "Writing..." : current ? "Write a fresh one" : "Write it now";
  return (
    <div className={brief ? "brief-state" : "brief-state alone"}>
      <p role="status">
        {busy && slow ? "Still writing. A long brief takes a few minutes." : says}
      </p>
      {enabled && slot.canAsk && (
        <CodyButton kind="small" label={label} disabled={busy} onClick={ask}>
          {label}
        </CodyButton>
      )}
      <ErrorNote error={error} />
    </div>
  );
}

/** The last few, one tap away, and the way to all of them. */
function Earlier({
  lines,
  shown,
  words,
}: {
  lines: BriefLine[];
  shown: number | null;
  /** With room for them, each has its first words. */
  words: boolean;
}) {
  // Two on one day need their times.
  const twice = (line: BriefLine) => lines.filter((l) => l.forDate === line.forDate).length > 1;
  return (
    <nav className={words ? "brief-days-list" : "brief-days-row"} aria-label="Earlier briefs">
      <div>
        {lines.map((line) => {
          const { weekday, date } = shortParts(line.forDate);
          return (
            <Link
              key={line.id}
              to={`/brief/${line.id}`}
              aria-current={line.id === shown}
              aria-label={`${longDate(line.forDate)}${twice(line) ? `, ${timeOf(line.createdAt)}` : ""}`}
            >
              <b>
                {weekday} {date}
              </b>
              {twice(line) && <small>{timeOf(line.createdAt)}</small>}
              {words && <span>{line.words}</span>}
            </Link>
          );
        })}
      </div>
      <Link to="/brief/all" className="brief-all">
        <Icon name="search" size={16} />
        All
        <span className="sr-only"> earlier briefs</span>
      </Link>
    </nav>
  );
}
