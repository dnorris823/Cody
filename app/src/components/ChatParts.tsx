// The pieces of the chat with Cody. ChatWidget.tsx puts them together.

import { type DragEvent, Fragment, type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";
import { ATTACHMENT_ACCEPT } from "../../shared/attachments.ts";
import { choiceName, choiceParts } from "../../shared/chatModels.ts";
import { splitLinks } from "../../shared/links.ts";
import { withTasks } from "../../shared/plans.ts";
import { chatTitle } from "../lib/chatTitle.ts";
import type { Chat } from "../lib/useChat.ts";
import { ChatChoiceSheet } from "./ChatChoiceSheet.tsx";
import { MessageFiles, UploadChips } from "./ChatFiles.tsx";
import { StepsEditor } from "./ChoreSteps.tsx";
import { FeedbackCard } from "./Feedback.tsx";
import { Icon } from "./Icon.tsx";
import { PastChats } from "./PastChats.tsx";
import { PlanReviewForm } from "./PlanDraft.tsx";
import { planLink } from "./Plans.tsx";
import { Sheet } from "./Sheet.tsx";
import { CodyButton, CodyLegend } from "./ui.tsx";

export interface ChatPartProps {
  chat: Chat;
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
export function Formatted({ text, links }: { text: string; links: LinkMode }) {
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

/** Files dropped anywhere on the panel join the message. */
export function dropFiles({ enabled, attach }: Chat) {
  return {
    onDragOver: (e: DragEvent) => {
      if (enabled && e.dataTransfer.types.includes("Files")) e.preventDefault();
    },
    onDrop: (e: DragEvent) => {
      if (!enabled || e.dataTransfer.files.length === 0) return;
      e.preventDefault();
      attach(e.dataTransfer.files);
    },
  };
}

/** The panel's title, and Past chats, New chat and Close. */
export function ChatHead({ chat }: ChatPartProps) {
  const { conversation, busy, setShowPast, startOver, setOpen } = chat;
  return (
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
  );
}

/** What shows before the first message, or when chat isn't set up. */
export function ChatIntro({ chat }: ChatPartProps) {
  const { state, messages, busy, setOpen } = chat;
  return (
    <>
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
            something up on the web. Cody can add and reassign chores, and every change shows on the
            History page.
          </p>
          <CodyLegend />
          <div className="chat-ways">
            <Link to="/tell" className="pill" onClick={() => setOpen(false)}>
              Tell Cody everything
            </Link>
            <Link to="/reset" className="pill" onClick={() => setOpen(false)}>
              Plan the week together
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

/** The saved messages, oldest first. */
export function ChatMessages({ chat }: ChatPartProps) {
  return (
    <>
      {chat.messages.map((m) => (
        <div key={m.id} className={`bubble ${m.role}`}>
          <MessageFiles files={m.attachments} />
          {m.text && <Formatted text={m.text} links={m.role === "assistant" ? "open" : "typed"} />}
          {m.model && <p className="bubble-by">{choiceName(m.model, m.effort)}</p>}
        </div>
      ))}
    </>
  );
}

/** My message while it is on its way. */
export function ChatPending({ chat }: ChatPartProps) {
  const { pending, pendingFiles } = chat;
  if (pending === null) return null;
  return (
    <div className="bubble user">
      {pendingFiles.length > 0 && <p className="bubble-by">Sending {pendingFiles.join(", ")}</p>}
      {pending && <Formatted text={pending} links="typed" />}
    </div>
  );
}

/** What Cody changed just now, each with Undo, and what waits for a yes. */
export function ChatChanges({ chat }: ChatPartProps) {
  const { did, takeBack, asks, dropAsk, settle, busy } = chat;
  const [settling, setSettling] = useState(false);
  const answer = async (yes: boolean) => {
    setSettling(true);
    await settle(yes);
    setSettling(false);
  };
  return (
    <>
      {did.length > 0 && (
        <ul className="chat-did" aria-label="What Cody changed">
          {did.map((d) => (
            <li key={d.key}>
              <span>{d.undone ? <s>{d.says}</s> : d.says}</span>
              {d.undoId !== null && !d.undone && (
                <button type="button" className="today-link" onClick={() => void takeBack(d)}>
                  Undo
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {asks.length > 0 && !busy && (
        <section className="bubble assistant chat-asks" aria-label="Waiting for your yes">
          <ul>
            {asks.map((a) => (
              <li key={a.id}>
                <span>{a.says}</span>
                {asks.length > 1 && (
                  <button
                    type="button"
                    className="ghost icon-button"
                    aria-label={`Leave out: ${a.says}`}
                    disabled={settling}
                    onClick={() => dropAsk(a.id)}
                  >
                    <Icon name="close" size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="button-row">
            <button
              type="button"
              className="primary"
              disabled={settling}
              onClick={() => void answer(true)}
            >
              {asks.length === 1 ? "Do it" : `Do all ${asks.length}`}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={settling}
              onClick={() => void answer(false)}
            >
              Leave it
            </button>
          </div>
        </section>
      )}
    </>
  );
}

/** Steps and plans Cody drafted, waiting for the person to save them. */
export function ChatDrafts({ chat }: ChatPartProps) {
  const { proposals, dropProposal, drafts, setOpenDraft, setOpen, feedback, sentFeedback } = chat;
  return (
    <>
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
            onClose={() => dropProposal(p.key)}
          />
        </div>
      ))}
      {feedback.map((f) => (
        <div key={f.key} className="bubble assistant steps-card">
          <FeedbackCard {...f} onSent={(sent) => sentFeedback(f.key, sent)} />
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
                {withTasks(d.review.tasks.filter((t) => t.keep).length)}. Nothing is saved until you
                save it.
              </p>
              <button type="button" className="primary" onClick={() => setOpenDraft(d.key)}>
                Look it over
              </button>
            </>
          )}
        </div>
      ))}
    </>
  );
}

/** Whichever sheet is open over the panel: a drafted plan, past chats, or the model and style. */
export function ChatSheets({ chat }: ChatPartProps) {
  const { state, busy, conversation, drafts, openDraft, choice, input } = chat;
  return (
    <>
      {drafts
        .filter((d) => d.key === openDraft && d.saved === null)
        .map((d) => {
          return (
            <Sheet key={d.key} title="New plan" onClose={() => chat.setOpenDraft(null)}>
              <PlanReviewForm
                review={d.review}
                setReview={(change) =>
                  chat.updateDraft(d.key, (x) => ({ ...x, review: change(x.review) }))
                }
                onSaved={(saved) => chat.updateDraft(d.key, (x) => ({ ...x, saved }))}
                onDiscard={() => chat.dropDraft(d.key)}
              />
            </Sheet>
          );
        })}

      {chat.showPast && (
        <PastChats
          currentId={conversation?.id ?? null}
          busy={busy}
          onOpen={chat.openChat}
          onChanged={chat.setConversation}
          onDeleted={(id) => {
            if (conversation?.id === id) chat.startOver();
          }}
          onClose={() => chat.setShowPast(false)}
        />
      )}

      {chat.showChoice && state && choice && (
        <ChatChoiceSheet
          models={state.models}
          value={choice}
          onChange={chat.setPicked}
          onClose={() => {
            chat.setShowChoice(false);
            input.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** The message box: the words on top, then attach, model, voice and send in a row. */
export function ChatComposer({ chat }: ChatPartProps) {
  const { state, uploads, attach, input, draft, setDraft, dictation, choice, busy } = chat;
  const picker = useRef<HTMLInputElement>(null);
  return (
    <form
      className={`chat-composer${state?.enabled === false ? " off" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        void chat.submit();
      }}
    >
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
            onClick={() => chat.setShowChoice(true)}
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
  );
}
