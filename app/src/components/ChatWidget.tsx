// Chat with Cody, floating over every page (issues 28, 170 and 184).
//
// Closed, it is a round button. Open, it covers the screen on a phone and is a
// side panel on a computer. The conversation stays put while you move between
// pages, and each message tells Cody which page you are looking at. The
// history button lists past chats, and any of them can be reopened. The
// message box is one rounded composer: the words on top, then the attach,
// model, voice and send buttons in a row under them.
//
// What it knows and does is in useChat.ts, and its pieces are in ChatParts.tsx.
// A theme may bring a panel of its own made from both.

import { useEffect, useRef } from "react";
import { useChat } from "../lib/useChat.ts";
import { useLook } from "../themes/LookProvider.tsx";
import { useWide } from "../themes/look.ts";
import { BriefLine } from "./BriefLine.tsx";
import {
  ChatComposer,
  ChatDrafts,
  ChatHead,
  ChatIntro,
  ChatMessages,
  type ChatPartProps,
  ChatPending,
  ChatSheets,
  dropFiles,
  Formatted,
} from "./ChatParts.tsx";
import { Icon } from "./Icon.tsx";

/** The chat. A theme with a panel of its own draws it, and the app's panel is the default. */
export function ChatWidget() {
  const { parts } = useLook();
  const chat = useChat();
  // A theme with its own layout is still loading.
  if (!parts) return null;
  return parts.Chat ? <parts.Chat chat={chat} /> : <StandardChat chat={chat} />;
}

function StandardChat({ chat }: ChatPartProps) {
  const { online, open, setOpen, state, reply, pending, working, proposals, drafts, error } = chat;
  const end = useRef<HTMLDivElement>(null);
  const wide = useWide();

  // Keep the newest words in view while Cody answers.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on every change in content
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [state, reply, pending, working, proposals, drafts.length]);

  if (!online && !open) return null;
  if (!open) {
    return (
      <button
        type="button"
        className="chat-fab"
        onClick={() => setOpen(true)}
        aria-label="Chat with Cody"
      >
        <Icon name="chat" size={26} />
        <span className="fab-word">Ask Cody</span>
      </button>
    );
  }
  return (
    <section className="chat-panel" aria-label="Chat with Cody" {...dropFiles(chat)}>
      <ChatHead chat={chat} />
      {/* On a phone the chat covers the page the line leads to. */}
      <BriefLine onOpen={() => !wide && setOpen(false)} />
      <div className="chat-log" aria-live="polite">
        <ChatIntro chat={chat} />
        <ChatMessages chat={chat} />
        <ChatPending chat={chat} />
        <ChatDrafts chat={chat} />
        {chat.busy && (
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
      <ChatSheets chat={chat} />
      <ChatComposer chat={chat} />
    </section>
  );
}
