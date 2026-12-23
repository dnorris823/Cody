// The first step of the Sunday reset: talk, with an agenda to talk through. One
// tap starts listening. The words land in a box anyone can edit, and typing in it
// works just as well.

import { useLayoutEffect, useRef, useState } from "react";
import { choiceName, choiceParts } from "../../shared/chatModels.ts";
import { scanForNeverStore } from "../../shared/neverStore.ts";
import { type ResetAgenda, TALK_MAX } from "../../shared/reset.ts";
import type { ChatChoice } from "../../shared/types.ts";
import { useListening, useWakeLock } from "../lib/listening.ts";
import type { ResetSession } from "../lib/resetSession.ts";
import { useSession } from "../lib/session.tsx";
import { Icon } from "./Icon.tsx";
import { Card, CodyButton, CodyLegend, ErrorNote, Person } from "./ui.tsx";

export function ResetTalk({
  session,
  change,
  agenda,
  off,
  error,
  setError,
  choice,
  onPick,
  onDone,
  onStartOver,
}: {
  session: ResetSession;
  change: (patch: Partial<ResetSession>) => void;
  agenda: ResetAgenda | undefined;
  /** No API key on the server. */
  off: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  choice: ChatChoice | null;
  onPick: () => void;
  onDone: (talk: string) => void;
  onStartOver: () => void;
}) {
  const { talk } = session;
  const listening = useListening(talk, (text) => change({ talk: text }));
  const { supported, on } = listening;
  const [finishing, setFinishing] = useState(false);
  useWakeLock(on);

  const box = useRef<HTMLTextAreaElement>(null);
  // Words arrive at the end while someone edits in the middle. Their place stays.
  const place = useRef<[number, number] | null>(null);
  const el = box.current;
  if (el && document.activeElement === el) place.current = [el.selectionStart, el.selectionEnd];
  // biome-ignore lint/correctness/useExhaustiveDependencies: only new words move the box
  useLayoutEffect(() => {
    const now = box.current;
    if (!now) return;
    if (document.activeElement === now) {
      if (place.current) now.setSelectionRange(...place.current);
    } else {
      now.scrollTop = now.scrollHeight;
    }
  }, [talk]);

  async function done() {
    setFinishing(true);
    const said = (await listening.finish()).trim();
    setFinishing(false);
    change({ talk: said });
    if (said.length > TALK_MAX) {
      setError("That's more than Cody can read at once. Shorten it a little, then tap Done.");
      return;
    }
    // Show which words, because nobody can find them in ten minutes of talk.
    const secret = scanForNeverStore(said)[0];
    if (secret) {
      setError(
        "Part of this looks like a password or a card number, so Cody won't read it. It's selected in the box. Take it out, then tap Done.",
      );
      requestAnimationFrame(() => {
        box.current?.focus();
        box.current?.setSelectionRange(secret.start, secret.end);
      });
      return;
    }
    onDone(said);
  }

  const label = finishing ? "Getting the last words…" : "Done talking";
  return (
    <div className="grid two reset-talk">
      <Card>
        {supported ? (
          <div className={`reset-mic${on ? " on" : ""}`}>
            <button
              type="button"
              className="reset-mic-button"
              onClick={() => (on ? listening.pause() : listening.start())}
              disabled={off || finishing}
              aria-label={on ? "Pause listening" : "Start listening"}
            >
              <Icon name={on ? "pause" : "mic"} size={30} />
            </button>
            <div role="status">
              <h2>{on ? "Listening" : talk ? "Paused" : "Tap to start listening"}</h2>
              <span className="muted small">
                {on
                  ? listening.quiet
                    ? "No words for a while. If you're talking, tap pause, then start again. Your keyboard's microphone works too."
                    : "Leave the phone on the table. Tap to pause."
                  : talk
                    ? "Tap to carry on."
                    : "It hears everyone, and doesn't know who is who."}
              </span>
            </div>
          </div>
        ) : (
          <p className="muted">
            This browser can't listen, so type what you decide. On a phone, the microphone on the
            keyboard works too.
          </p>
        )}
        <ErrorNote error={listening.error} />
        <label className="reset-said">
          <span>What you said</span>
          <textarea
            id="reset-talk"
            ref={box}
            className="plain-text"
            value={talk}
            onChange={(e) => {
              place.current = [e.target.selectionStart, e.target.selectionEnd];
              listening.edit(e.target.value);
              change({ talk: e.target.value });
              setError(null);
            }}
            rows={talk === "" ? 2 : 6}
            disabled={off || finishing}
            placeholder="Your words show up here. Fix them, or type instead."
          />
        </label>
        <ErrorNote error={error} />
        <div className="button-row">
          <CodyButton
            label={label}
            onClick={() => void done()}
            disabled={off || finishing || talk.trim() === "" || choice === null}
          >
            {label}
          </CodyButton>
          {choice && (
            <button
              type="button"
              className="ghost composer-model"
              onClick={onPick}
              aria-label={`Model and thinking: ${choiceName(choice.model, choice.effort)}. Change`}
              title="Model and thinking"
            >
              <strong>{choiceParts(choice.model, choice.effort).model}</strong>
              <span className="composer-thinking">
                {choiceParts(choice.model, choice.effort).thinking}
              </span>
            </button>
          )}
          {talk.trim() !== "" && (
            <button type="button" className="ghost" onClick={onStartOver} disabled={finishing}>
              Start over
            </button>
          )}
        </div>
      </Card>
      <Agenda agenda={agenda} />
      <div className="reset-print">
        <p className="muted small">
          What you said stays on this device until you finish, and then it's deleted. Cody reads it
          and doesn't save it.
          {supported && " Your phone's own voice typing turns the sound into words."}
        </p>
        <CodyLegend />
      </div>
    </div>
  );
}

const longDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

const NO_CALENDAR = {
  "not-connected": "The calendar isn't connected.",
  "access-lost": "Cody lost its access to the calendar. The Calendar page says what to do.",
  unavailable: "Google Calendar isn't answering right now.",
};

/** What to talk about: last week's wins, what still waits, and the days ahead. */
function Agenda({ agenda }: { agenda: ResetAgenda | undefined }) {
  const { userById } = useSession();
  if (!agenda) return <Card title="Talk about">{null}</Card>;
  const { wins, waiting, calendar } = agenda;
  const won = wins.filter((w) => w.count > 0);
  const days = calendar.status === "ok" ? calendar.days.filter((d) => d.events.length > 0) : [];
  return (
    <Card title="Talk about">
      <h3 className="sheet-subhead">Last week's wins</h3>
      {won.length === 0 && <p className="muted">Nothing marked done yet. What went well?</p>}
      <ul className="reset-agenda">
        {won.map((w) => (
          <li key={w.userId}>
            <Person user={userById(w.userId)} size="sm" />
            <span>
              {w.count} done, with {w.titles.join(", ")}
            </span>
          </li>
        ))}
      </ul>
      <h3 className="sheet-subhead">What slipped</h3>
      {waiting.length === 0 && <p className="muted">Nothing. Everything is up to date.</p>}
      <ul className="reset-agenda">
        {waiting.map((c) => (
          <li key={c.id}>
            <span>{c.title}</span>
            <span className="muted small">{userById(c.effectiveAssigneeId)?.name ?? "Nobody"}</span>
          </li>
        ))}
      </ul>
      <h3 className="sheet-subhead">The days ahead</h3>
      {calendar.status !== "ok" && <p className="muted">{NO_CALENDAR[calendar.status]}</p>}
      {calendar.status === "ok" && days.length === 0 && (
        <p className="muted">Nothing on the calendar.</p>
      )}
      <ul className="reset-agenda reset-days">
        {days.map((d) => (
          <li key={d.date}>
            <strong>{longDay(d.date)}</strong>
            <ul>
              {d.events.map((e) => (
                <li key={e.key}>
                  {e.title}
                  {!e.holiday && e.time && <span className="muted">, {e.time}</span>}
                  {e.overlapsWith.length > 0 && <span className="tag">Overlaps</span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Card>
  );
}
