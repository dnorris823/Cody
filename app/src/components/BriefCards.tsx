import { useState } from "react";
import { Link } from "react-router";
import {
  type Brief,
  type BriefKind,
  type BriefSlot,
  type BriefsResponse,
  weekdayName,
} from "../../shared/types.ts";
import { clock } from "../brief/words.ts";
import { api, notifyChanged, send } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Card, CodyButton, ErrorNote, timeAgo } from "./ui.tsx";

const TITLE: Record<BriefKind, string> = { morning: "Today", weekly: "This week" };

function waitingText(kind: BriefKind, slot: BriefSlot): string {
  if (slot.mode === "on-demand") {
    return kind === "morning"
      ? "Ask Cody for a brief of today whenever you want one."
      : "Ask Cody for a brief of the week whenever you want one.";
  }
  const at = `${slot.weekday === null ? "" : `${weekdayName(slot.weekday)} `}at ${clock(slot.time)}`;
  if (kind === "weekly") return `Your weekly brief arrives ${at}.`;
  return slot.weekday === null ? `Your brief arrives ${at}.` : `Your next brief arrives ${at}.`;
}

/**
 * A brief, as plain text. Its links are under it, from the search and never from the words,
 * so nothing in the text can be tapped.
 */
export function BriefText({ brief }: { brief: Pick<Brief, "body" | "sources"> }) {
  return (
    <>
      <p className="brief">{brief.body}</p>
      {brief.sources.length > 0 && (
        <ul className="brief-sources" aria-label="Where the topics come from">
          {brief.sources.map(({ title, url }) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                {title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const ToYourBrief = ({ kind }: { kind: BriefKind }) => (
  <Link to={kind === "weekly" ? "/brief?weekly" : "/brief"}>Change your brief</Link>
);

function BriefCard({ kind, slot }: { kind: BriefKind; slot: BriefSlot }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const { latest } = slot;
  const askLabel = busy ? "Writing..." : latest ? "Write a fresh one" : "Write it now";
  const button = slot.canAsk && (
    <CodyButton kind="small" label={askLabel} disabled={busy} onClick={ask}>
      {askLabel}
    </CodyButton>
  );

  return (
    <Card title={TITLE[kind]} aside={latest ? button : null}>
      {latest ? (
        <>
          <BriefText brief={latest} />
          <p className="muted small">
            Cody wrote this <time dateTime={latest.createdAt}>{timeAgo(latest.createdAt)}</time>.{" "}
            <ToYourBrief kind={kind} />
          </p>
        </>
      ) : (
        <div className="brief-waiting">
          <p className="muted">
            {waitingText(kind, slot)} <ToYourBrief kind={kind} />
          </p>
          {button}
        </div>
      )}
      <ErrorNote error={error} />
    </Card>
  );
}

/**
 * The morning and weekly briefs. A brief that is off shows nothing, and so
 * does everything when the server has no API key.
 */
export function BriefCards() {
  const { data } = useLoad(() => api<BriefsResponse>("/briefs"));
  if (!data?.enabled) return null;
  const kinds = (["morning", "weekly"] as const).filter((k) => data[k].mode !== "off");
  return (
    <>
      {kinds.map((kind) => (
        <BriefCard key={kind} kind={kind} slot={data[kind]} />
      ))}
    </>
  );
}

/**
 * The briefs over the talk with Cody. The one that is there now is a line, with its first
 * words, until someone opens it. A brief's notification opens it at once.
 */
export function ChatBriefs({ open }: { open: boolean }) {
  const { data } = useLoad(() => api<BriefsResponse>("/briefs"));
  if (!data?.enabled) return null;
  const kinds = (["morning", "weekly"] as const).filter((k) => data[k].mode !== "off");
  if (kinds.length === 0) return null;
  const latest = kinds
    .flatMap((k) => (data[k].latest ? [data[k].latest] : []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return (
    <details className="chat-briefs" open={open}>
      <summary>
        <b>{latest ? TITLE[latest.kind] : "Briefs"}</b>
        <span>{latest?.body ?? "What Cody writes in the morning and once a week."}</span>
      </summary>
      {kinds.map((kind) => (
        <BriefCard key={kind} kind={kind} slot={data[kind]} />
      ))}
    </details>
  );
}
