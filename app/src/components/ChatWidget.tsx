// Chat with Cody, floating over every page (issues 28, 170 and 184).
//
// Closed, it is a round button. Open, it covers the screen on a phone and is a
// side panel on a computer. The conversation stays put while you move between
// pages, and each message tells Cody which page you are looking at. The
// history button lists past chats, and any of them can be reopened. The
// message box is one rounded composer: the words on top, then the attach,
// model, voice and send buttons in a row under them.

import { type FormEvent, Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { ATTACHMENT_ACCEPT } from "../../shared/attachments.ts";
import { choiceName, choiceParts } from "../../shared/chatModels.ts";
import { splitLinks } from "../../shared/links.ts";
import { withTasks } from "../../shared/plans.ts";
import type {
  ChatChoice,
  ChatConversation,
  ChatEvent,
  ChatMessage,
  ChatState,
  Plan,
  StepProposal,
} from "../../shared/types.ts";
import { api, getDevUser, notifyChanged } from "../lib/api.ts";
import { chatTitle } from "../lib/chatTitle.ts";
import { connection, useOnline } from "../lib/connection.ts";
import { useDictation } from "../lib/dictation.ts";
import { type PlanReview, startReview } from "../lib/planReview.ts";
import { pages } from "../pages/registry.tsx";
import { ChatChoiceSheet } from "./ChatChoiceSheet.tsx";
import { MessageFiles, UploadChips, useUploads } from "./ChatFiles.tsx";
import { StepsEditor } from "./ChoreSteps.tsx";
import { Icon } from "./Icon.tsx";
import { PastChats } from "./PastChats.tsx";
import { PlanReviewForm } from "./PlanDraft.tsx";
import { planLink } from "./Plans.tsx";
import { Sheet } from "./Sheet.tsx";
import { CodyButton, CodyLegend } from "./ui.tsx";

const TOOL_LABEL: Record<string, string> = {
  list_chores: "Checking chores",
  list_areas: "Checking areas",
  list_tags: "Checking tags",
  add_chore: "Adding a chore",
  complete_chore: "Marking it done",
  assign_chore: "Reassigning",
  list_notes: "Reading notes",
  add_note: "Saving a note",
  edit_note: "Updating a note",
  read_calendar: "Reading the calendar",
  find_events: "Searching the calendar",
  recent_history: "Checking history",
  break_down_chore: "Breaking it down",
  draft_plan: "Writing the list",
  list_plan_templates: "Checking templates",
  read_guide: "Reading the guide",
  WebSearch: "Searching the web",
};

let nextProposal = 0;

/** A plan Cody drafted in the chat, as the person has changed it. `saved` is set once they save. */
interface PlanInChat {
  key: number;
  review: PlanReview;
  saved: Plan | null;
}

/**
 * What to do with a link. A saved answer's links open. While an answer streams,
 * each shows as its label, because the server checks links as it saves. A
 * person's own message shows exactly what they typed.
 */
type LinkMode = "open" | "label" | "typed";

/** **bold** and links inside one line. Never renders HTML. */
function inline(line: string, links: LinkMode): ReactNode[] {
  return line
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts never reorder
        <strong key={i}>{linked(part.slice(2, -2), links)}</strong>
      ) : (
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts never reorder
        <Fragment key={i}>{linked(part, links)}</Fragment>
      ),
    );
}

function linked(words: string, links: LinkMode): ReactNode {
  if (links === "typed") return words;
  return splitLinks(words).map((part, i) => {
    if (typeof part === "string") return part;
    if (links === "label") return part.label;
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts never reorder
      <a key={i} href={part.url} target="_blank" rel="noreferrer">
        {part.label}
      </a>
    );
  });
}

/** Paragraphs and simple bullet lists, the only formatting Cody uses. */
function Formatted({ text, links }: { text: string; links: LinkMode }) {
  // A list right under a line, such as "Sources:", still reads as a list.
  const spaced = text.replace(/^(?!\s*[-*] )(.*\S.*)\n(?=\s*[-*] )/gm, "$1\n\n");
  return (
    <>
      {spaced.split(/\n{2,}/).map((block, i) => {
        const lines = block.split("\n");
        const bullets = lines.every((l) => /^\s*[-*] /.test(l));
        return bullets ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks never reorder
          <ul key={i}>
            {lines.map((l, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lines never reorder
              <li key={j}>{inline(l.replace(/^\s*[-*] /, ""), links)}</li>
            ))}
          </ul>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks never reorder
          <p key={i}>
            {lines.map((l, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lines never reorder
              <span key={j}>
                {j > 0 && <br />}
                {inline(l, links)}
              </span>
            ))}
          </p>
        );
      })}
    </>
  );
}

/** POST a message and yield each server-sent event as it arrives. */
async function* ask(
  text: string,
  page: string | null,
  conversationId: number | null,
  choice: ChatChoice | null,
  attachmentIds: number[],
): AsyncGenerator<ChatEvent> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const devUser = getDevUser();
  if (devUser) headers["x-cody-dev-user"] = devUser;
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers,
      body: JSON.stringify({ text, page, conversationId, ...choice, attachmentIds }),
    });
  } catch {
    connection.markOffline();
    yield { type: "error", error: "Cody isn't reachable right now." };
    return;
  }
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    yield { type: "error", error: body.error ?? `Request failed (${res.status})` };
    return;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const data = frame
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) yield JSON.parse(data) as ChatEvent;
    }
  }
}

export function ChatWidget() {
  const online = useOnline();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ChatState | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Steps Cody proposed in this conversation, waiting for the person to save or dismiss.
  const [proposals, setProposals] = useState<Array<StepProposal & { key: number }>>([]);
  // Plans Cody drafted in this conversation. Each keeps its changes until it is saved.
  const [drafts, setDrafts] = useState<PlanInChat[]>([]);
  const [openDraft, setOpenDraft] = useState<number | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [showChoice, setShowChoice] = useState(false);
  // A model or thinking level picked for the next message. Null keeps what the
  // open chat ran on last, or the person's default for a new chat.
  const [picked, setPicked] = useState<ChatChoice | null>(null);
  // Opening the panel the first time loads the chat used last. After that the
  // panel keeps whatever chat the person moved to, including a new empty one.
  const loaded = useRef(false);
  // Counts each send and each switch of chat. A stream still open from an
  // earlier send, while Cody names its chat, must not touch a later view.
  const view = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const busy = pending !== null;
  const uploads = useUploads();
  const picker = useRef<HTMLInputElement>(null);
  // The names of files on the message being sent, until it is saved.
  const [pendingFiles, setPendingFiles] = useState<string[]>([]);
  const dictation = useDictation(setDraft);

  useEffect(() => {
    if (!open) return;
    if (!loaded.current) {
      loaded.current = true;
      api<ChatState>("/chat")
        .then(setState)
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    }
    input.current?.focus();
    // A sheet over the panel closes itself on Escape. Leave the panel open.
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && !document.querySelector("dialog[open]") && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Keep the newest words in view while Cody answers.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on every change in content
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [state, reply, pending, working, proposals, drafts.length]);

  if (!online && !open) return null;

  const page = pages.find((p) => p.path === location.pathname)?.title ?? null;
  const choice: ChatChoice | null =
    picked ??
    (state
      ? {
          model: state.conversation?.model ?? state.defaults.model,
          effort: state.conversation?.effort ?? state.defaults.effort,
        }
      : null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    const attachmentIds = uploads.ids;
    if ((!text && attachmentIds.length === 0) || busy || uploads.uploading) return;
    dictation.stop();
    setDraft("");
    setError(null);
    setPending(text);
    setPendingFiles(uploads.items.flatMap((u) => (u.saved ? [u.saved.name] : [])));
    setReply("");
    let changed = false;
    let into = state?.conversation?.id ?? null;
    const mine = ++view.current;
    const current = () => view.current === mine;
    let sent = false;
    for await (const event of ask(text, page, into, choice, attachmentIds)) {
      if (event.type === "conversation") {
        // The message is saved, and its files now belong to it.
        if (!sent) {
          sent = true;
          uploads.clear();
        }
        const conversation = event.conversation;
        into = conversation.id;
        // The new chat this message started, or a new title for the open chat.
        setState((s) =>
          s && (s.conversation?.id === conversation.id || (current() && s.conversation === null))
            ? { ...s, conversation }
            : s,
        );
        continue;
      }
      if (!current()) continue;
      if (event.type === "text") {
        setWorking(null);
        setReply((r) => r + event.text);
      } else if (event.type === "tool") {
        setWorking(TOOL_LABEL[event.name] ?? "Working");
        if (!event.name.startsWith("list_") && !event.name.startsWith("read_")) changed = true;
      } else if (event.type === "steps") {
        const proposal = { ...event.proposal, key: nextProposal++ };
        setProposals((list) => [...list, proposal]);
      } else if (event.type === "plan") {
        const draft = { key: nextProposal++, review: startReview(event.draft, true), saved: null };
        setDrafts((list) => [...list, draft]);
      } else if (event.type === "done") {
        // Reload rather than trust the stream: the saved answer may differ.
        // The stream stays open a moment longer while Cody names a new chat.
        const saved =
          into === null
            ? null
            : await api<ChatState>(`/chat/conversations/${into}`).catch(() => null);
        if (!current()) continue;
        // The chat now remembers the choice, so the pick is no longer needed.
        if (saved) {
          setState(saved);
          setPicked(null);
        }
        setPending(null);
        setPendingFiles([]);
        setReply("");
        setWorking(null);
        if (changed) notifyChanged();
        changed = false;
        input.current?.focus();
      } else if (event.type === "error") {
        setError(event.error);
        setDraft(text);
      }
    }
    if (changed) notifyChanged();
    if (!current()) return;
    setPending(null);
    setPendingFiles([]);
    setReply("");
    setWorking(null);
  }

  /** Files from the picker, a paste or a drop. */
  function attach(files: FileList | File[] | null | undefined) {
    const list = Array.from(files ?? []);
    if (list.length > 0) void uploads.add(list);
  }

  /** An empty chat. It is saved only once the first message is sent. */
  function startOver() {
    view.current++;
    setPicked(null);
    setProposals([]);
    setDrafts([]);
    setState((s) => (s ? { ...s, conversation: null, messages: [] } : s));
    setError(null);
    input.current?.focus();
  }

  async function openChat(chat: ChatConversation) {
    const mine = ++view.current;
    setShowPast(false);
    setPicked(null);
    setError(null);
    setProposals([]);
    setDrafts([]);
    try {
      const opened = await api<ChatState>(`/chat/conversations/${chat.id}`);
      if (view.current === mine) setState(opened);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    input.current?.focus();
  }

  if (!open) {
    return (
      <button
        type="button"
        className="chat-fab"
        onClick={() => setOpen(true)}
        aria-label="Chat with Cody"
      >
        <Icon name="chat" size={26} />
      </button>
    );
  }

  const messages: ChatMessage[] = state?.messages ?? [];
  const conversation = state?.conversation ?? null;
  const lastSaved = messages.at(-1);
  // Once the person's message is saved it is in the list. Don't show it twice.
  const showPending =
    pending !== null && !(lastSaved?.role === "user" && lastSaved.text === pending);

  return (
    <section
      className="chat-panel"
      aria-label="Chat with Cody"
      onDragOver={(e) => {
        if (state?.enabled && e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!state?.enabled || e.dataTransfer.files.length === 0) return;
        e.preventDefault();
        attach(e.dataTransfer.files);
      }}
    >
      <header className="chat-head">
        <div className="chat-head-title">
          <h2>Cody</h2>
          {conversation && <p>{chatTitle(conversation)}</p>}
        </div>
        <button
          type="button"
          className="ghost icon-button"
          onClick={() => setShowPast(true)}
          disabled={busy}
          aria-label="Past chats"
          title="Past chats"
        >
          <Icon name="history" />
        </button>
        <button
          type="button"
          className="ghost icon-button"
          onClick={startOver}
          disabled={busy || conversation === null}
          aria-label="New chat"
          title="New chat"
        >
          <Icon name="compose" />
        </button>
        <button
          type="button"
          className="ghost icon-button"
          onClick={() => setOpen(false)}
          aria-label="Close chat"
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="chat-log" aria-live="polite">
        {state && !state.enabled && (
          <p className="chat-note">
            Chat isn't set up on this server yet. It needs an Anthropic API key in its{" "}
            <code>.env</code>.
          </p>
        )}
        {state?.enabled && messages.length === 0 && !busy && (
          <div className="chat-empty">
            <h3>What can Cody help with?</h3>
            <p className="chat-empty-help">
              Ask about chores, the calendar or anything in Cody's notes, or ask Cody to look
              something up on the web. Cody can add and reassign chores, and every change shows on
              the History page.
            </p>
            <CodyLegend />
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.role}`}>
            <MessageFiles files={m.attachments} />
            {m.text && (
              <Formatted text={m.text} links={m.role === "assistant" ? "open" : "typed"} />
            )}
            {m.model && <p className="bubble-by">{choiceName(m.model, m.effort)}</p>}
          </div>
        ))}
        {showPending && (
          <div className="bubble user">
            {pendingFiles.length > 0 && (
              <p className="bubble-by">Sending {pendingFiles.join(", ")}</p>
            )}
            {pending && <Formatted text={pending} links="typed" />}
          </div>
        )}
        {proposals.map((p) => (
          <div key={p.key} className="bubble assistant steps-card">
            <p>
              Steps for <strong>{p.choreTitle}</strong>. Nothing is saved until you save them.
            </p>
            <StepsEditor
              choreId={p.choreId}
              choreTitle={p.choreTitle}
              initial={p.steps}
              proposedByCody
              onClose={() => setProposals((current) => current.filter((x) => x.key !== p.key))}
            />
          </div>
        ))}
        {drafts.map((d) => (
          <div key={d.key} className="bubble assistant steps-card">
            {d.saved ? (
              <p>
                Saved <strong>{d.saved.title}</strong>
                {withTasks(d.saved.tasks)}.{" "}
                <Link to={planLink(d.saved.id)} onClick={() => setOpen(false)}>
                  Open the plan
                </Link>
              </p>
            ) : (
              <>
                <p>
                  <strong>{d.review.title}</strong>
                  {withTasks(d.review.tasks.filter((t) => t.keep).length)}. Nothing is saved until
                  you save it.
                </p>
                <button type="button" className="primary" onClick={() => setOpenDraft(d.key)}>
                  Look it over
                </button>
              </>
            )}
          </div>
        ))}
        {busy && (
          <div className="bubble assistant">
            {reply ? <Formatted text={reply} links="label" /> : null}
            {(working || !reply) && <p className="chat-working">{working ?? "Thinking"}…</p>}
          </div>
        )}
        {error && (
          <p className="error small" role="alert">
            {error}
          </p>
        )}
        <div ref={end} />
      </div>

      {drafts
        .filter((d) => d.key === openDraft && d.saved === null)
        .map((d) => {
          const update = (change: (draft: PlanInChat) => PlanInChat) =>
            setDrafts((list) => list.map((x) => (x.key === d.key ? change(x) : x)));
          return (
            <Sheet key={d.key} title="New plan" onClose={() => setOpenDraft(null)}>
              <PlanReviewForm
                review={d.review}
                setReview={(change) => update((x) => ({ ...x, review: change(x.review) }))}
                onSaved={(saved) => update((x) => ({ ...x, saved }))}
                onDiscard={() => setDrafts((list) => list.filter((x) => x.key !== d.key))}
              />
            </Sheet>
          );
        })}

      {showPast && (
        <PastChats
          currentId={conversation?.id ?? null}
          busy={busy}
          onOpen={openChat}
          onChanged={(chat) =>
            setState((s) =>
              s && s.conversation?.id === chat.id ? { ...s, conversation: chat } : s,
            )
          }
          onDeleted={(id) => {
            if (conversation?.id === id) startOver();
          }}
          onClose={() => setShowPast(false)}
        />
      )}

      {showChoice && state && choice && (
        <ChatChoiceSheet
          models={state.models}
          value={choice}
          onChange={setPicked}
          onClose={() => {
            setShowChoice(false);
            input.current?.focus();
          }}
        />
      )}

      <form className={`chat-composer${state?.enabled === false ? " off" : ""}`} onSubmit={submit}>
        {(uploads.items.length > 0 || uploads.error) && (
          <div className="chat-uploads">
            <UploadChips items={uploads.items} onRemove={uploads.remove} />
            {uploads.error && (
              <p className="error small" role="alert">
                {uploads.error}
              </p>
            )}
            <p className="chat-hint">
              Don't attach passwords or card numbers. Files are deleted after 30 days.
            </p>
          </div>
        )}
        <textarea
          ref={input}
          className="composer-input"
          rows={2}
          value={draft}
          maxLength={4000}
          placeholder={
            state?.enabled === false
              ? "Chat isn't set up"
              : dictation.listening
                ? "Listening…"
                : "Ask Cody anything"
          }
          disabled={state?.enabled === false}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            // A screenshot pasted from the clipboard. Pasted words go in as usual.
            if (state?.enabled && e.clipboardData.files.length > 0) {
              e.preventDefault();
              attach(e.clipboardData.files);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          aria-label="Message to Cody"
        />
        {dictation.error && (
          <p className="error small composer-error" role="alert">
            {dictation.error}
          </p>
        )}
        {state?.enabled && choice && (
          <div className="composer-bar">
            <button
              type="button"
              className="ghost composer-icon"
              onClick={() => picker.current?.click()}
              disabled={busy}
              aria-label="Attach files"
              title="Attach photos, screenshots, PDFs, text or Word files"
            >
              <Icon name="attach" size={20} />
            </button>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              accept={ATTACHMENT_ACCEPT}
              onChange={(e) => {
                attach(e.currentTarget.files);
                e.currentTarget.value = "";
              }}
            />
            <span className="composer-gap" />
            <button
              type="button"
              className="ghost composer-model"
              onClick={() => setShowChoice(true)}
              disabled={busy}
              aria-label={`Model and thinking: ${choiceName(choice.model, choice.effort)}. Change model, thinking or style`}
              title="Model, thinking and style"
            >
              <strong>{choiceParts(choice.model, choice.effort).model}</strong>
              <span className="composer-thinking">
                {choiceParts(choice.model, choice.effort).thinking}
              </span>
            </button>
            {dictation.supported && (
              <button
                type="button"
                className={`ghost composer-icon${dictation.listening ? " listening" : ""}`}
                onClick={() =>
                  dictation.listening ? dictation.stop() : dictation.start(draft.trim())
                }
                disabled={busy}
                aria-pressed={dictation.listening}
                aria-label={dictation.listening ? "Stop voice typing" : "Voice typing"}
                title={
                  dictation.listening
                    ? "Stop voice typing"
                    : "Voice typing. Your browser's speech service turns it into words."
                }
              >
                <Icon name={dictation.listening ? "stop" : "mic"} size={20} />
              </button>
            )}
            <CodyButton
              type="submit"
              label="Send"
              className="composer-send"
              disabled={busy || uploads.uploading || (!draft.trim() && uploads.ids.length === 0)}
            >
              <Icon name="up" size={18} />
            </CodyButton>
          </div>
        )}
      </form>
    </section>
  );
}
