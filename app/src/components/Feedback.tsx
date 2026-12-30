// The Feedback tab at the edge of every page. Somebody says what they think of Cody, Cody turns
// it into one or more issues, and they send the text they see. The issues are public, so nothing
// goes out that they didn't read.

import { type FormEvent, useState } from "react";
import { matchPath, useLocation } from "react-router";
import {
  BODY_MAX,
  FEEDBACK_KINDS,
  FEEDBACK_TITLE_MAX,
  type FeedbackDraft,
  type FeedbackItem,
  type FeedbackPlace,
  type FeedbackSent,
  KIND_NAMES,
  WORDS_MAX,
} from "../../shared/feedback.ts";
import { themeLabel } from "../../shared/themes.ts";
import { send } from "../lib/api.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { pages } from "../pages/registry.tsx";
import { useLook } from "../themes/LookProvider.tsx";
import { useWide } from "../themes/look.ts";
import { Icon } from "./Icon.tsx";
import { Sheet } from "./Sheet.tsx";
import { CodyButton, ErrorNote } from "./ui.tsx";

/** What they typed, so closing the box by accident loses nothing. */
let kept = "";

export function Feedback() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="feedback-tab" onClick={() => setOpen(true)}>
        Feedback
      </button>
      {open && <FeedbackSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** The page by its name. An id in the address could say too much. */
function usePlace(): FeedbackPlace {
  const { pathname } = useLocation();
  const { theme } = useLook();
  const page = pages.find((p) => matchPath(p.path, pathname))?.title ?? "Not here";
  return { page, theme: themeLabel(theme), screen: useWide() ? "computer" : "phone" };
}

function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const place = usePlace();
  const [draft, setDraft] = useState<FeedbackDraft | null>(null);
  const [sent, setSent] = useState<FeedbackSent[] | null>(null);
  return (
    <Sheet title={sent ? "Sent" : draft ? "Send this?" : "Feedback"} onClose={onClose} side>
      {sent ? (
        <Thanks sent={sent} onMore={() => (setSent(null), setDraft(null))} />
      ) : draft ? (
        <Check draft={draft} place={place} onBack={() => setDraft(null)} onSent={setSent} />
      ) : (
        <Say place={place} onDraft={setDraft} />
      )}
    </Sheet>
  );
}

function Say({
  place,
  onDraft,
}: {
  place: FeedbackPlace;
  onDraft: (draft: FeedbackDraft) => void;
}) {
  const [words, setWords] = useState(kept);
  const { busy, error, submit } = useSubmit();
  const go = (e: FormEvent) => {
    e.preventDefault();
    void submit(async () =>
      onDraft(await send<FeedbackDraft>("POST", "/feedback/draft", { words, place })),
    );
  };
  return (
    <form className="stack feedback" onSubmit={go}>
      <label>
        <span>What should be different?</span>
        <textarea
          data-first
          rows={6}
          maxLength={WORDS_MAX}
          value={words}
          onChange={(e) => {
            kept = e.target.value;
            setWords(kept);
          }}
          placeholder="Take the weather off this page. The text is too small."
        />
      </label>
      <p className="muted small">
        Say it any way you like. Cody makes a request out of it, and you see it before it's sent.
      </p>
      <ErrorNote error={error} />
      <CodyButton label="Next" type="submit" disabled={busy || words.trim().length < 3}>
        {busy ? "Sorting…" : "Next"}
      </CodyButton>
    </form>
  );
}

function Check({
  draft,
  place,
  onBack,
  onSent,
}: {
  draft: FeedbackDraft;
  place: FeedbackPlace;
  onBack: () => void;
  onSent: (sent: FeedbackSent[]) => void;
}) {
  const [items, setItems] = useState(() => draft.items.map((item, key) => ({ ...item, key })));
  const { busy, error, submit } = useSubmit();
  const change = (key: number, part: Partial<FeedbackItem>) =>
    setItems(items.map((i) => (i.key === key ? { ...i, ...part } : i)));
  const go = (e: FormEvent) => {
    e.preventDefault();
    void submit(async () => {
      const all = items.map(({ key: _, ...item }) => item);
      const { sent } = await send<{ sent: FeedbackSent[] }>("POST", "/feedback", {
        items: all,
        place,
      });
      kept = "";
      onSent(sent);
    });
  };
  return (
    <form className="stack feedback" onSubmit={go}>
      <p className="feedback-public">
        <b>Anyone on the internet can read this.</b>{" "}
        {draft.plain
          ? "Cody couldn't sort it, so these are your own words. Take out names and anything private."
          : "Cody left out names. Check that nothing private is in it, and change what you like."}
      </p>
      {items.map((item) => (
        <fieldset key={item.key} className="feedback-item">
          <legend className="sr-only">{item.title}</legend>
          <div className="feedback-kind">
            <select
              aria-label="What kind"
              value={item.kind}
              onChange={(e) => change(item.key, { kind: e.target.value as FeedbackItem["kind"] })}
            >
              {FEEDBACK_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {KIND_NAMES[kind]}
                </option>
              ))}
            </select>
            {items.length > 1 && (
              <button
                type="button"
                className="ghost icon-button"
                aria-label={`Leave out "${item.title}"`}
                onClick={() => setItems(items.filter((i) => i.key !== item.key))}
              >
                <Icon name="close" />
              </button>
            )}
          </div>
          <input
            aria-label="Title"
            value={item.title}
            maxLength={FEEDBACK_TITLE_MAX}
            required
            onChange={(e) => change(item.key, { title: e.target.value })}
          />
          <textarea
            aria-label="What it says"
            rows={5}
            maxLength={BODY_MAX}
            value={item.body}
            onChange={(e) => change(item.key, { body: e.target.value })}
          />
          {item.sameAs !== null && (
            <p className="muted small">
              Somebody asked for this before. It goes under that request, so it isn't there twice.
            </p>
          )}
        </fieldset>
      ))}
      <ErrorNote error={error} />
      <div className="page-actions">
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Sending…" : "Send"}
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={onBack}>
          Back
        </button>
      </div>
    </form>
  );
}

function Thanks({ sent, onMore }: { sent: FeedbackSent[]; onMore: () => void }) {
  const waits = sent.some((s) => s.url === null);
  return (
    <div className="stack feedback" role="status">
      <ul className="feedback-sent">
        {sent.map(({ title, url }) => (
          <li key={title}>
            {url ? (
              <a href={url} target="_blank" rel="noreferrer">
                {title}
              </a>
            ) : (
              title
            )}
          </li>
        ))}
      </ul>
      <p>
        {waits
          ? "GitHub can't be reached just now. Cody keeps it and sends it by itself."
          : "It's on the list. You get a notification when it's in Cody, if they are on."}
      </p>
      <div>
        <button type="button" className="secondary" onClick={onMore}>
          Something else
        </button>
      </div>
    </div>
  );
}
