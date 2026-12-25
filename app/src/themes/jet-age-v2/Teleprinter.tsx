// Cody, on the teleprinter. The machine always stands in the same place: its top
// edge is the sill of the window, and its sides are the sides of the desk.
//
// Everything on the paper sits on one grid of 28px lines. The green bars are
// three lines deep, there is one sprocket hole a line, and photos, cards and
// keys are whole numbers of lines. Nothing can drift off the bars.
//
// What the chat knows and does is the app's own, in useChat.ts and ChatParts.tsx.

import {
  Component,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router";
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
} from "../../components/ChatParts.tsx";
import { Icon } from "../../components/Icon.tsx";
import type { Chat } from "../../lib/useChat.ts";
import { setDesk } from "./desk.ts";
import { punches, ready, speed, units, upTo } from "./printed.ts";
import { useDesktop } from "./Shell.tsx";
import { sound } from "./sound.ts";

const LINE = 28;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = () => window.matchMedia("(pointer: coarse)").matches;

/** Two questions to start from. They fill the box, and nothing is sent until Send. */
const STARTS = ["What's left tonight?", "Plan a weekend away"];

export function Teleprinter({ chat }: ChatPartProps) {
  const { open, setOpen, online, busy, conversation, messages, input, refocus } = chat;
  const desktop = useDesktop();
  const machine = useRef<HTMLElement>(null);
  const bay = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLSpanElement>(null);
  const [rush, setRush] = useState(false);

  // A phone's keyboard would cover the paper the moment the machine came up. It
  // comes when someone taps the box.
  useLayoutEffect(() => {
    refocus.current = desktop || !touch();
  }, [refocus, desktop]);
  const amber = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !refocus.current) bay.current?.focus({ preventScroll: true });
    // Put away with the keyboard's Escape, the focus goes back to where it came from.
    const { activeElement } = document;
    const lost = activeElement === document.body || machine.current?.contains(activeElement);
    if (!open && wasOpen.current && lost) amber.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open, refocus]);

  // On a phone the page keys put the machine away. A desktop has room for both.
  const { key } = useLocation();
  const from = useRef(key);
  useEffect(() => {
    if (from.current === key) return;
    from.current = key;
    if (!desktop) setOpen(false);
  }, [key, desktop, setOpen]);

  const keyboard = useKeyboard(open && !desktop);
  const typing = keyboard !== null;
  // The window comes down to meet the machine, wherever its top edge is.
  useLayoutEffect(() => {
    const el = machine.current;
    if (!open || !el) return setDesk({ sill: null });
    if (typing) return;
    const measure = () => {
      el.style.setProperty("--sill", `${el.offsetTop}px`);
      setDesk({ sill: el.offsetTop });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, typing]);
  useEffect(() => () => setDesk({ sill: null, said: null }), []);

  // ---------------------------------------------------------- printing

  const { answer, printed, finish } = useAnswer(chat);
  const lastSaid =
    answer?.text ?? (messages.at(-1)?.role === "assistant" ? messages.at(-1)?.text : null);
  useEffect(() => setDesk({ said: open ? (lastSaid ?? null) : null }), [open, lastSaid]);
  // A tap prints the rest at once, for this answer only.
  useEffect(() => {
    if (busy) setRush(false);
  }, [busy]);

  // A new number for each sheet of paper, so changing chat tears one off. My first
  // message turns the blank sheet into a chat, and stays on the same sheet.
  const id = chat.state ? (conversation?.id ?? null) : undefined;
  const [sheet, setSheet] = useState({ id, n: 0 });
  if (sheet.id !== id) {
    const same = sheet.id === undefined || (sheet.id === null && busy);
    setSheet({ id, n: sheet.n + (same ? 0 : 1) });
  }

  const blank = chat.state?.enabled && messages.length === 0 && !busy && !answer;
  return (
    <>
      <button
        ref={amber}
        type="button"
        className="ja2-amber"
        onClick={() => setOpen(!open)}
        disabled={!online && !open}
        aria-expanded={open}
        aria-label={open ? "Put Cody away" : "Chat with Cody"}
        title={open ? "Put Cody away" : "Chat with Cody"}
      >
        <Icon name="spark" size={26} />
        <span className="fab-word">Ask Cody</span>
      </button>
      <section
        ref={machine}
        className={`ja2-printer${open ? " up" : ""}${typing ? " typing" : ""}`}
        style={
          keyboard ? { top: keyboard.top, height: keyboard.height, bottom: "auto" } : undefined
        }
        inert={!open}
        aria-label="Chat with Cody"
        {...dropFiles(chat)}
      >
        <ChatHead chat={chat} />
        <Bay ref={bay} open={open} onTap={() => answer && setRush(true)}>
          <Sheet n={sheet.n} bay={bay} open={open}>
            <OnLines>
              <ChatIntro chat={chat} />
              {blank && (
                <p className="ja2-starts">
                  {STARTS.map((words) => (
                    <button
                      key={words}
                      type="button"
                      className="secondary"
                      onClick={() => {
                        chat.setDraft(words);
                        input.current?.focus();
                      }}
                    >
                      {words}
                    </button>
                  ))}
                </p>
              )}
            </OnLines>
            {/* The answer still printing is saved already, so it waits its turn. */}
            <ChatMessages
              chat={answer?.saved ? { ...chat, messages: messages.slice(0, -1) } : chat}
            />
            <ChatPending chat={chat} />
            {answer && (
              <div className="bubble assistant">
                <Printing
                  text={answer.text}
                  ended={answer.saved}
                  rush={rush}
                  ball={ball}
                  start={printed}
                  onEnd={finish}
                />
              </div>
            )}
            {/* Cards wait at the end of the paper. They step aside while Cody prints, and
                stay mounted, so nothing typed into one is lost. */}
            <OnLines>
              <div hidden={busy || answer !== null}>
                <ChatDrafts chat={chat} stamp={(title) => <Holes title={title} />} />
              </div>
            </OnLines>
          </Sheet>
        </Bay>
        <div className="ja2-roller" aria-hidden="true">
          <i />
          <i />
          <span ref={ball}>
            <TypeBall />
          </span>
        </div>
        <div className="ja2-front">
          <Status chat={chat} printing={answer !== null} />
          <ChatComposer chat={chat} />
        </div>
        <Announcer chat={chat} />
        <ChatSheets chat={chat} />
      </section>
    </>
  );
}

/**
 * The answer on the paper that isn't fully printed yet. While Cody answers it is
 * the stream. Then it is the saved message, until the ball reaches its end.
 */
function useAnswer(chat: Chat) {
  const { reply, busy, messages, open } = chat;
  const last = messages.at(-1);
  const chatId = chat.conversation?.id ?? null;
  // How many letters of this answer are down, kept when the saved one takes over.
  const printed = useRef(0);
  // The chat it belongs to, and the last message before it, so an older answer or
  // another chat's is never taken for it.
  const [live, setLive] = useState<{ chatId: number | null; after: number } | null>(null);
  const streaming = busy && reply !== "";
  if (streaming && live?.chatId !== chatId) {
    setLive({ chatId, after: live?.after ?? last?.id ?? 0 });
  }
  const saved =
    !busy && last?.role === "assistant" && live?.chatId === chatId && last.id !== live.after;
  // An error, another chat, or nobody watching: there is nothing left to print.
  if (live && !busy && (!saved || !open)) setLive(null);
  useEffect(() => {
    if (!live) printed.current = 0;
  }, [live]);
  if (!streaming && !(live && saved && open)) return { answer: null, printed, finish: () => {} };
  const text = busy ? reply : (last?.text ?? "");
  return { answer: { text, saved }, printed, finish: () => setLive(null) };
}

/** Where a phone's keyboard leaves room, or null while it is down. */
function useKeyboard(on: boolean): { top: number; height: number } | null {
  const [room, setRoom] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return setRoom(null);
    const measure = () => {
      // Pinching in also makes the view smaller. That is not a keyboard.
      const covered = window.innerHeight - view.height * view.scale;
      const next = covered > 140 ? { top: view.offsetTop, height: view.height } : null;
      setRoom((now) => (now?.top === next?.top && now?.height === next?.height ? now : next));
    };
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
    };
  }, [on]);
  return room;
}

// ------------------------------------------------------------ the paper

/** The newest line is at the end. On a sheet with nothing on it yet, the start is what to read. */
function toNewest(bay: HTMLElement) {
  bay.scrollTop = bay.querySelector(".chat-empty") ? 0 : bay.scrollHeight;
}

/** The part you scroll. It follows the newest line until someone scrolls back to read. */
function Bay({
  ref,
  open,
  onTap,
  children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  open: boolean;
  onTap: () => void;
  children: ReactNode;
}) {
  const atEnd = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Only a hand turns following off. A page that grows also moves the scroll
    // position, and judging by that alone left long answers behind.
    const look = () =>
      requestAnimationFrame(() => {
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < LINE;
      });
    const by = ["wheel", "touchmove", "keyup", "pointerup"] as const;
    for (const name of by) el.addEventListener(name, look, { passive: true });
    const paper = el.firstElementChild as HTMLElement;
    let tall = paper.offsetHeight;
    let on = paper.dataset.sheet;
    // Runs after layout and before the screen draws, so the paper never flashes.
    const watch = new ResizeObserver(() => {
      const more = paper.offsetHeight - tall;
      const fresh = paper.dataset.sheet !== on;
      tall += more;
      on = paper.dataset.sheet;
      if (atEnd.current || fresh) toNewest(el);
      if (more <= 0 || fresh || !atEnd.current || calm() || el.closest("[inert]")) return;
      // The sprockets pull the paper up by the lines just added.
      const lines = Math.round(more / LINE);
      if (lines === 0) return;
      paper.animate([{ transform: `translateY(${more}px)` }, { transform: "none" }], {
        duration: Math.min(420, 40 + lines * 45),
        easing: lines > 1 ? `steps(${lines})` : "ease-out",
      });
    });
    watch.observe(el);
    watch.observe(paper);
    return () => {
      watch.disconnect();
      for (const name of by) el.removeEventListener(name, look);
    };
  }, [ref]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (open && el) {
      atEnd.current = true;
      toNewest(el);
    }
  }, [ref, open]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a tap only hurries the printing, which finishes by itself
    <div
      ref={ref}
      className="ja2-bay"
      role="log"
      aria-live="off"
      aria-label="The conversation"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a keyboard has to be able to scroll it
      tabIndex={0}
      onClick={onTap}
    >
      {children}
    </div>
  );
}

/**
 * The paper. A new chat tears this sheet off and feeds in the next. React gives a
 * class the last look at the page before it changes, so it copies the old sheet.
 */
class Sheet extends Component<{
  n: number;
  open: boolean;
  bay: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}> {
  private paper: HTMLDivElement | null = null;

  getSnapshotBeforeUpdate(before: { n: number }): HTMLElement | null {
    const { paper } = this;
    const bay = this.props.bay.current;
    if (before.n === this.props.n || !this.props.open || !paper || !bay || calm()) return null;
    const torn = paper.cloneNode(true) as HTMLElement;
    torn.className = "ja2-paper torn";
    torn.style.top = `${bay.offsetTop + paper.offsetTop - bay.scrollTop}px`;
    // It is on its way out. Nothing on it can be found, read or pressed.
    torn.inert = true;
    for (const el of torn.querySelectorAll("[id]")) el.removeAttribute("id");
    for (const el of torn.querySelectorAll("dialog")) el.remove();
    return torn;
  }

  componentDidUpdate(before: { n: number }, _state: unknown, torn: HTMLElement | null) {
    const { paper } = this;
    const bay = this.props.bay.current;
    if (before.n === this.props.n || !paper || !bay) return;
    toNewest(bay);
    if (!torn) return;
    bay.parentElement?.append(torn);
    torn
      .animate(
        [
          { transform: "none" },
          { transform: "translateY(-14px) rotate(-0.8deg)", offset: 0.3 },
          { transform: "translate(40px, -130%) rotate(7deg)" },
        ],
        { duration: 560, easing: "cubic-bezier(.5,0,.8,.5)" },
      )
      .finished.catch(() => {})
      .finally(() => torn.remove());
    sound.rip();
    const lines = Math.min(20, Math.round(paper.offsetHeight / LINE));
    for (const a of paper.getAnimations()) a.cancel();
    paper.animate([{ transform: `translateY(${lines * LINE}px)` }, { transform: "none" }], {
      duration: 160 + lines * 32,
      delay: 160,
      easing: `steps(${Math.max(1, lines)})`,
      fill: "backwards",
    });
  }

  render() {
    return (
      <div
        className="ja2-paper"
        data-sheet={this.props.n}
        ref={(el) => {
          this.paper = el;
        }}
      >
        {this.props.children}
      </div>
    );
  }
}

/** Anything the grid doesn't know the height of takes a whole number of lines. */
function OnLines({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [box, content] = [outer.current, inner.current];
    if (!box || !content) return;
    const measure = () => {
      box.style.height = `${Math.ceil(content.offsetHeight / LINE - 0.02) * LINE}px`;
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(content);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={outer} className="ja2-on-lines">
      <div ref={inner}>{children}</div>
    </div>
  );
}

// ------------------------------------------------------------ the type ball

const TYPED = "ja2-not-yet";

/** The last text on the paper, which holds the word being typed. */
function lastText(el: Node): Text | null {
  for (let i = el.childNodes.length - 1; i >= 0; i--) {
    const node = el.childNodes[i] as Node;
    if (node.nodeType === Node.TEXT_NODE && (node as Text).data.trim()) return node as Text;
    const found = lastText(node);
    if (found) return found;
  }
  return null;
}

/**
 * Text going down on the paper, a letter at a time. React draws it up to the word
 * being typed. The letters of that word the ball hasn't reached are there and
 * can't be seen yet, so the line never moves under them.
 */
function Printing({
  text,
  ended,
  rush,
  ball,
  start,
  onEnd,
}: {
  text: string;
  /** Nothing more is coming. */
  ended: boolean;
  rush: boolean;
  ball: RefObject<HTMLSpanElement | null>;
  /** Letters already down, which the saved answer starts from. */
  start: RefObject<number>;
  onEnd: () => void;
}) {
  const list = useMemo(() => units(text.slice(0, ready(text, ended))), [text, ended]);
  const total = useMemo(() => list.reduce((n, u) => n + u.letters, 0), [list]);
  const [down, setDown] = useState(start.current);
  const all = rush || calm();
  const letters = all ? total : Math.min(down, total);

  // The word being typed, and how many of its letters are down.
  let left = letters;
  let index = 0;
  for (; index < list.length; index++) {
    const n = list[index]?.letters ?? 0;
    if (left < n || (left === 0 && n > 0)) break;
    left -= n;
  }
  const word = left > 0 ? list[index] : undefined;
  const shown = upTo(text, word?.end ?? list[index - 1]?.end ?? 0);
  const hidden = word ? word.letters - left : 0;

  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = el.current && lastText(el.current);
    const carrier = ball.current;
    if (!node || !carrier) return;
    const words = node.data.trimEnd().length;
    const at = Math.max(0, words - hidden);
    const range = document.createRange();
    if ("highlights" in CSS) {
      if (hidden > 0) {
        range.setStart(node, at);
        range.setEnd(node, words);
        CSS.highlights.set(TYPED, new Highlight(range.cloneRange()));
      } else CSS.highlights.delete(TYPED);
    }
    if (calm()) return;
    range.setStart(node, Math.max(0, at - 1));
    range.setEnd(node, at);
    const letter = range.getBoundingClientRect();
    const track = carrier.parentElement?.getBoundingClientRect().left ?? 0;
    // The middle of the ball under the letter it has just struck.
    carrier.style.setProperty("--x", `${(letter.right - track - 28).toFixed(1)}px`);
    sound.tick();
  }, [hidden, ball]);

  useEffect(() => {
    const carrier = ball.current;
    return () => {
      if ("highlights" in CSS) CSS.highlights.delete(TYPED);
      // The type ball rests at the left margin.
      carrier?.style.setProperty("--x", "0px");
    };
  }, [ball]);

  // Runs only while there are letters waiting. A pause in the answer stops it.
  const waiting = !all && letters < total;
  const goal = useRef(total);
  goal.current = total;
  useEffect(() => {
    if (!waiting) return;
    let frame = 0;
    let credit = 0;
    let last = performance.now();
    const step = (now: number) => {
      // A phone that was asleep must not print a page in one go.
      credit += (Math.min(now - last, 100) * speed(goal.current - start.current)) / 1000;
      last = now;
      const more = Math.floor(credit);
      if (more > 0) {
        credit -= more;
        start.current = Math.min(goal.current, start.current + more);
        setDown(start.current);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [waiting, start]);

  const over = ended && !waiting;
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (over) end.current();
  }, [over]);

  return (
    <div ref={el} className="ja2-printing">
      <Formatted text={shown} links="label" />
    </div>
  );
}

// ------------------------------------------------------------ the front panel

/** One lamp and a few words: what the machine is doing. */
function Status({ chat, printing }: { chat: Chat; printing: boolean }) {
  const { error, dictation, working, busy, online, state } = chat;
  const [lamp, words] = error
    ? ["bad", error]
    : !online
      ? ["bad", "No connection to Cody"]
      : dictation.listening
        ? ["on", "Listening"]
        : busy || printing
          ? ["on", working ?? (printing ? "Printing" : "Thinking")]
          : state === null
            ? ["on", "Warming up"]
            : state.enabled
              ? ["ok", "Ready"]
              : ["off", "Not set up yet"];
  return (
    <p className={`ja2-status ${lamp}`} role={error ? "alert" : "status"}>
      <i />
      {words}
    </p>
  );
}

/** Says a finished answer once, for a screen reader. Reading each word as it prints would be noise. */
function Announcer({ chat }: ChatPartProps) {
  const { busy, messages, open } = chat;
  const [said, setSaid] = useState("");
  const was = useRef(false);
  const last = messages.at(-1);
  useEffect(() => {
    if (was.current && !busy && open && last?.role === "assistant") setSaid(last.text);
    if (busy) setSaid("");
    was.current = busy;
  }, [busy, last, open]);
  return (
    <div className="sr-only" role="status">
      {said && <Formatted text={said} links="label" />}
    </div>
  );
}

// ------------------------------------------------------------ drawings

/** The holes really spell the plan's title. */
function Holes({ title }: { title: string }) {
  const short = title.slice(0, 40);
  return (
    <svg
      className="ja2-holes"
      viewBox={`0 0 ${short.length * 11 + 6} 84`}
      height="84"
      aria-hidden="true"
    >
      <path d={punches(short)} />
    </svg>
  );
}

/** The type ball on its carrier. It rides along under the line it is printing. */
const TypeBall = () => (
  <svg viewBox="0 0 40 32" aria-hidden="true">
    <path className="arm" d="M8 32l5-11h14l5 11z" />
    <circle className="ball" cx="20" cy="13" r="11.500" />
    <path
      className="type"
      d="M10.500 9.500q9.500 4 19 0M8.800 14q11.200 4.600 22.400 0M10.500 18.600q9.500 4 19 0"
    />
    <path className="cap" d="M15 3.200h10l-1.500-2.700h-7z" />
  </svg>
);
