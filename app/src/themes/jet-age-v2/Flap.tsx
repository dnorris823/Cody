// Split-flap cards. A card is cut across the middle and turns over when what it
// says changes. Each one has a slot, its place on the board. A slot remembers
// what it showed last, so when the list changes the cards turn to the new words
// where they are, and rows never slide.

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from "react";
import { sound } from "./sound.ts";

interface Card {
  /** Changes when the card should turn. */
  says: string;
  html: string;
  top: string;
  low: string;
  colour: string;
}

const BLANK: Card = { says: "", html: "", top: "", low: "", colour: "" };
const LETTERS = "ABCDEFGHIKLMNOPRSTUVWXYZ";
/** What every slot showed last. */
const shown = new Map<string, Card>();
/** Cards that changed in this update. They turn together, once it is all laid out. */
let waiting: { el: HTMLElement; from: Card; to: Card; spell: boolean; after: number }[] = [];

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function read(el: HTMLElement, says: string): Card {
  const css = getComputedStyle(el);
  return {
    says,
    html: (el.firstElementChild as HTMLElement).innerHTML,
    top: css.getPropertyValue("--top"),
    low: css.getPropertyValue("--low"),
    colour: css.color,
  };
}

function half(el: HTMLElement, part: string, card: Card): HTMLElement {
  const h = document.createElement("span");
  h.className = `ja2-half ${part}`;
  h.setAttribute("aria-hidden", "true");
  h.style.setProperty("--top", card.top);
  h.style.setProperty("--low", card.low);
  h.style.color = card.colour;
  h.innerHTML = `<span class="ja2-face">${card.html}</span>`;
  el.append(h);
  return h;
}

/** Turns one card over, from what it showed to what it shows now. */
async function turn(el: HTMLElement, from: Card, to: Card, ms: number): Promise<void> {
  const parts = [half(el, "up", to), half(el, "down", from)];
  const falling = half(el, "up", from);
  const landing = half(el, "down", to);
  parts.push(falling, landing);
  falling.animate([{ transform: "rotateX(0)" }, { transform: "rotateX(-90deg)" }], {
    duration: ms / 2,
    easing: "ease-in",
    fill: "both",
  });
  await landing
    .animate([{ transform: "rotateX(90deg)" }, { transform: "rotateX(0)" }], {
      duration: ms / 2,
      delay: ms / 2,
      easing: "ease-out",
      fill: "both",
    })
    .finished.catch(() => {});
  for (const p of parts) p.remove();
}

/** Turns every card that changed. A code letter passes through a few others on the way. */
function turnAll() {
  const batch = waiting;
  waiting = [];
  if (calm()) return;
  // Read every place first, then write, so the page is laid out once.
  const inView = batch.map(({ el }) => {
    const box = el.getBoundingClientRect();
    return box.bottom > 0 && box.top < window.innerHeight;
  });
  let slowest = 0;
  batch.forEach(({ el, from, to, spell, after }, n) => {
    if (!inView[n] || !el.isConnected) return;
    const steps = spell ? 3 + (n % 3) : 0;
    slowest = Math.max(slowest, after + (steps + 1) * 85);
    const cards = [from];
    for (let i = 0; i < steps; i++) {
      cards.push({ ...to, html: LETTERS[Math.floor(Math.random() * LETTERS.length)] as string });
    }
    cards.push(to);
    // Until its turn comes, the old card stays up.
    const cover = half(el, "", from);
    setTimeout(async () => {
      for (let i = 1; i < cards.length; i++) {
        const last = i === cards.length - 1;
        const turning = turn(el, cards[i - 1] as Card, cards[i] as Card, last ? 150 : 85);
        cover.remove();
        await turning;
      }
    }, after);
  });
  sound.clatter(slowest);
}

export function Flap({
  slot,
  says,
  spell = false,
  after = 0,
  className = "",
  style,
  children,
}: {
  slot: string;
  /** The words or state on the card, as a key. A change turns it. */
  says: string;
  /** A single letter of a code. */
  spell?: boolean;
  /** How long it waits before it turns, so a board turns from the top. */
  after?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.get(slot) ?? BLANK;
    if (from.says === says) return;
    const to = read(el, says);
    shown.set(slot, to);
    if (waiting.length === 0) queueMicrotask(turnAll);
    waiting.push({ el, from, to, spell, after });
  }, [slot, says, spell, after]);
  return (
    <span ref={ref} className={`ja2-flap ${className}`} style={style}>
      <span className="ja2-face">{children}</span>
    </span>
  );
}

/** A short code, one card a letter. It is for the eye: the full title is next to it. */
export function Code({
  code,
  slot,
  tone,
  after = 0,
}: {
  code: string;
  slot: string;
  tone: string;
  after?: number;
}) {
  return (
    <span className="ja2-code" aria-hidden="true">
      {[...code].map((letter, i) => (
        <Flap
          // biome-ignore lint/suspicious/noArrayIndexKey: each letter has a fixed place
          key={i}
          slot={`${slot}-${i}`}
          says={`${letter}${tone}`}
          spell
          after={after + i * 35}
        >
          {letter}
        </Flap>
      ))}
    </span>
  );
}
