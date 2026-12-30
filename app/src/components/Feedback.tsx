// The Feedback tab at the edge of every page. Somebody says what they think of Cody, Cody turns
// it into one or more issues, and they send the text they see. The issues are public, so nothing
// goes out that they didn't read.

import { type FormEvent, type ReactNode, useRef, useState } from "react";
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
import type { ChatAttachment } from "../../shared/types.ts";
import { send } from "../lib/api.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { pages } from "../pages/registry.tsx";
import { useLook } from "../themes/LookProvider.tsx";
import { useWide } from "../themes/look.ts";
import { MessageFiles, UploadChips, useUploads } from "./ChatFiles.tsx";
import { Icon } from "./Icon.tsx";
import { Sheet } from "./Sheet.tsx";
import { CodyButton, ErrorNote } from "./ui.tsx";

/** What they typed, so closing the box by accident loses nothing. */
let kept = "";

export function Feedback() {
  const [open, setOpen] = useState(false);
  // Here, so closing the box by accident keeps the pictures too.
  const uploads = useUploads();
  return (
    <>
      <button type="button" className="feedback-tab" onClick={() => setOpen(true)}>
        Feedback
      </button>
      {open && <FeedbackSheet uploads={uploads} onClose={() => setOpen(false)} />}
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

type Uploads = ReturnType<typeof useUploads>;

function FeedbackSheet({ uploads, onClose }: { uploads: Uploads; onClose: () => void }) {
  const place = usePlace();
  const [draft, setDraft] = useState<FeedbackDraft | null>(null);
  const [sent, setSent] = useState<FeedbackSent[] | null>(null);
  return (
    <Sheet title={sent ? "Sent" : draft ? "Send this?" : "Feedback"} onClose={onClose} side>
      {sent ? (
        <Thanks sent={sent} onMore={() => (setSent(null), setDraft(null))} />
      ) : draft ? (
        <Check
          draft={draft}
          place={place}
          pictureIds={uploads.ids}
          pictures={<UploadChips items={uploads.items} onRemove={uploads.remove} />}
          onBack={() => setDraft(null)}
          onSent={(all) => {
            kept = "";
            uploads.clear();
            setSent(all);
          }}
        />
      ) : (
        <Say place={place} uploads={uploads} onDraft={setDraft} />
      )}
    </Sheet>
  );
}

function Say({
  place,
  uploads,
  onDraft,
}: {
  place: FeedbackPlace;
  uploads: Uploads;
  onDraft: (draft: FeedbackDraft) => void;
}) {
  const [words, setWords] = useState(kept);
  const { busy, error, submit } = useSubmit();
  const picker = useRef<HTMLInputElement>(null);
  const go = (e: FormEvent) => {
    e.preventDefault();
    void submit(async () =>
      onDraft(
        await send<FeedbackDraft>("POST", "/feedback/draft", {
          words,
          place,
          attachmentIds: uploads.ids,
        }),
      ),
    );
  };
  const attach = (files: FileList | null) => {
    const pictures = Array.from(files ?? []).filter((f) => f.type.startsWith("image/"));
    if (pictures.length > 0) void uploads.add(pictures);
    return pictures.length > 0;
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
          onPaste={(e) => attach(e.clipboardData.files) && e.preventDefault()}
          placeholder="Take the weather off this page. The text is too small."
        />
      </label>
      <UploadChips items={uploads.items} onRemove={uploads.remove} />
      <ErrorNote error={uploads.error} />
      <div>
        <button type="button" className="secondary" onClick={() => picker.current?.click()}>
          <Icon name="attach" size={18} /> Add a screenshot
        </button>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            attach(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
      </div>
      <p className="muted small">
        Say it any way you like. Cody makes a request out of it, and you see it before it's sent.
      </p>
      <ErrorNote error={error} />
      <CodyButton
        label="Next"
        type="submit"
        disabled={busy || uploads.uploading || words.trim().length < 3}
      >
        {busy ? "Sorting…" : "Next"}
      </CodyButton>
    </form>
  );
}

function Check({
  draft,
  place,
  pictureIds,
  pictures,
  onBack,
  onSent,
}: {
  draft: FeedbackDraft;
  place: FeedbackPlace;
  /** The screenshots that go along. */
  pictureIds: readonly number[];
  pictures: ReactNode;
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
        attachmentIds: pictureIds,
      });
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
      {pictureIds.length > 0 && (
        <div className="stack">
          {pictures}
          <p className="muted small">
            {pictureIds.length === 1 ? "The screenshot isn't" : "The screenshots aren't"} public.
            Cody keeps {pictureIds.length === 1 ? "it" : "them"} at home until this is done.
          </p>
        </div>
      )}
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

/** Feedback that Cody wrote in the chat. The same check as in the tab, and then it goes. */
export function FeedbackCard({
  draft,
  pictures,
  sent,
  onSent,
}: {
  draft: FeedbackDraft;
  pictures: ChatAttachment[];
  sent: FeedbackSent[] | null;
  onSent: (sent: FeedbackSent[]) => void;
}) {
  const place = usePlace();
  const [open, setOpen] = useState(false);
  const [without, setWithout] = useState(false);
  if (sent) return <Thanks sent={sent} />;
  const count = draft.items.length;
  const sending = without ? [] : pictures;
  return (
    <>
      <p>
        <strong>{count === 1 ? draft.items[0]?.title : `${count} requests about Cody`}</strong>.
        Nothing is sent until you send it.
      </p>
      <button type="button" className="primary" onClick={() => setOpen(true)}>
        Look it over
      </button>
      {open && (
        <Sheet title="Send this?" onClose={() => setOpen(false)}>
          <Check
            draft={draft}
            place={place}
            pictureIds={sending.map((p) => p.id)}
            pictures={
              <>
                <MessageFiles files={sending} />
                <button type="button" className="today-link" onClick={() => setWithout(true)}>
                  Leave {pictures.length === 1 ? "it" : "them"} out
                </button>
              </>
            }
            onBack={() => setOpen(false)}
            onSent={onSent}
          />
        </Sheet>
      )}
    </>
  );
}

function Thanks({ sent, onMore }: { sent: FeedbackSent[]; onMore?: () => void }) {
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
      {onMore && (
        <div>
          <button type="button" className="secondary" onClick={onMore}>
            Something else
          </button>
        </div>
      )}
    </div>
  );
}
