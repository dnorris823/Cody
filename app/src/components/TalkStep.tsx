// The first step of a long talk with Cody: talk, beside something to talk about. One
// tap starts listening. The words land in a box anyone can edit, and typing in it
// works just as well. The Sunday reset and Tell Cody both start here.

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { choiceName, choiceParts } from "../../shared/chatModels.ts";
import { scanForNeverStore } from "../../shared/neverStore.ts";
import { TALK_MAX } from "../../shared/talk.ts";
import type { ChatChoice } from "../../shared/types.ts";
import { useListening, useWakeLock } from "../lib/listening.ts";
import { Icon } from "./Icon.tsx";
import { Card, CodyButton, CodyLegend, ErrorNote } from "./ui.tsx";

export function TalkStep({
  talk,
  setTalk,
  children,
  hint,
  off,
  error,
  setError,
  choice,
  onPick,
  onDone,
  onStartOver,
}: {
  talk: string;
  setTalk: (talk: string) => void;
  /** What to talk about, beside the box. */
  children: ReactNode;
  /** What to do with the phone, under "Listening" and before the first tap. */
  hint: { before: string; during: string };
  /** No API key on the server. */
  off: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  choice: ChatChoice | null;
  onPick: () => void;
  onDone: (talk: string) => void;
  onStartOver: () => void;
}) {
  const listening = useListening(talk, setTalk);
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
    setTalk(said);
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
                    : hint.during
                  : talk
                    ? "Tap to carry on."
                    : hint.before}
              </span>
            </div>
          </div>
        ) : (
          <p className="muted">
            This browser can't listen, so type it. On a phone, the microphone on the keyboard works
            too.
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
              setTalk(e.target.value);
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
      {children}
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
