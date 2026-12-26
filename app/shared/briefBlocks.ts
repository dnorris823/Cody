// A rich brief: a list of blocks that the server reads from the model's text, and the cards
// that code fills in between.
//
// The model writes a few kinds of formatting and places a card by its name, such as
// [[weather]] on a line of its own. Everything else it writes is plain text. Nothing here makes
// a link, a picture or HTML from the model's words, and a card never holds a word of them.

import { clockOf, kindWord } from "./forecast.ts";
import { splitLinks } from "./links.ts";
import { howSoon } from "./offers.ts";
import type { BriefKind, BriefSource } from "./types.ts";
import type { SkyNow } from "./weather.ts";

// ---------------------------------------------------------------- the blocks

/** Words, some of them bold. */
export type Words = Array<string | { b: string }>;

export type TextBlock =
  | { t: "h"; text: string }
  | { t: "p"; words: Words }
  | { t: "ul" | "ol"; items: Words[] }
  /** Something code says, such as that the brief stops early. */
  | { t: "note"; text: string };

export type BriefBlock = TextBlock | { t: "card"; card: BriefCard };

// ---------------------------------------------------------------- the cards

export interface CardEvent {
  key: string;
  title: string;
  /** "2 PM to 3 PM", as the calendar says it. */
  time: string;
  allDay: boolean;
  /** ISO times, or dates for an all-day event. */
  start: string;
  end: string;
  color: string;
  calendar: string;
  /** Another event that day is on at the same time. */
  clash: boolean;
}
export interface CardDay {
  date: string;
  events: CardEvent[];
}
export interface CardChore {
  id: number;
  title: string;
  /** "Due by Saturday, January 17", or "". */
  note: string;
  minutes: number;
}
export interface CardHour extends SkyNow {
  at: string;
  temperature: number;
  chance: number | null;
  light: boolean;
}
export interface CardPlan {
  id: number;
  title: string;
  on: string;
  ends: string;
  tasks: number;
  left: number;
}
export interface CardTopic {
  /** What the person typed. Null when one text is about all of them. */
  topic: string | null;
  text: string;
  sources: BriefSource[];
}
export const FUN_KINDS = [
  { value: "fact", label: "A fact" },
  { value: "word", label: "A word" },
  { value: "joke", label: "A joke" },
  { value: "history", label: "This day in history" },
] as const;
export type FunKind = (typeof FUN_KINDS)[number]["value"];

/** What a card said when the brief was written. `date` is always the family's. */
export type BriefCard =
  /** Null days: the calendar couldn't be read. */
  | { is: "events"; kind: BriefKind; date: string; days: CardDay[] | null }
  | { is: "chores"; minutes: number; chores: CardChore[] }
  | { is: "soon" | "waiting"; chores: CardChore[] }
  | { is: "dinner"; name: string | null; facts: string }
  | { is: "weather"; at: string; said: string; hours: CardHour[]; zone: string }
  | { is: "offers"; text: string }
  | { is: "tomorrow"; date: string; events: CardEvent[] | null; chores: CardChore[] }
  | { is: "groceries"; items: string[] }
  | { is: "plans"; date: string; plans: CardPlan[] }
  | { is: "done"; titles: string[] }
  | {
      is: "back";
      kind: BriefKind;
      days: Array<{ date: string; done: string[]; dinner: string | null }>;
    }
  | { is: "topics"; topics: CardTopic[] }
  | { is: "ideas"; kind: BriefKind; ideas: string[] }
  | { is: "fun"; kind: FunKind; text: string; sources: BriefSource[] };

/** The parts that have a card. Notes don't: they only help Cody write. */
export type CardPart = BriefCard["is"];

// ---------------------------------------------------------------- reading the model's text

/**
 * The text with no address left in it. A brief shows its links under the topics, from the
 * search. This also stops a page from asking somebody to type an address.
 */
export const withoutLinks = (text: string): string =>
  splitLinks(text)
    .map((part) => (typeof part === "string" ? part : part.label))
    .join("")
    .replace(/\bhttps?:\/\/\S+/gi, "")
    .replace(/ {2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();

const MARKER = /^[*_`\s]*\[\[\s*([a-z]+)\s*\]\][*_`\s.:]*$/i;
const ANY_MARKER = /\[\[[^[\]]*\]\]/g;
/** The most blocks one brief can have, whatever the model writes. */
const MOST_BLOCKS = 300;

/** What stands between two brackets after a link's name, with one more pair in it at most. */
const TARGET = String.raw`\((?:[^()]|\([^()]*\))*\)`;
const PICTURE = new RegExp(String.raw`!\[[^\]]*\]${TARGET}`, "g");
const LINK = new RegExp(String.raw`\[([^[\]]*)\]${TARGET}`, "g");

/** Pictures and HTML go before the addresses do, because an address can hide the end of a tag. */
const withoutTags = (text: string): string =>
  text
    .replace(PICTURE, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?[a-z][^<>]*>/gi, "");

/** One line without the markup a brief doesn't have. Bold stays. */
const plainLine = (line: string): string =>
  line
    .replace(ANY_MARKER, "")
    .replace(LINK, "$1")
    .replace(/`+/g, "")
    // A row of a table is its cells.
    .replace(/^\s*\|(.*)\|\s*$/, (_, cells: string) =>
      /[^\s|:-]/.test(cells)
        ? cells
            .split("|")
            .map((c) => c.trim())
            .filter(Boolean)
            .join(", ")
        : "",
    )
    .replace(/(^|[^*\w])\*(?![*\s])([^*]+?)\*(?!\*)/g, "$1$2")
    .replace(/(^|\W)_(?!_)([^_]+?)_(?=\W|$)/g, "$1$2")
    .trim();

/** Plain words from something a model or a web page wrote, on one line. */
export const oneLine = (text: string): string =>
  plainLine(withoutLinks(withoutTags(text)).replace(/\s+/g, " ")).replace(/\*\*|__/g, "");

function wordsOf(text: string): Words {
  const words: Words = [];
  let last = 0;
  for (const match of text.matchAll(/(\*\*|__)(?=\S)(.+?)\1/gs)) {
    if (match.index > last) words.push(text.slice(last, match.index));
    words.push({ b: match[2] as string });
    last = match.index + match[0].length;
  }
  if (last < text.length) words.push(text.slice(last));
  // A pair that never closed is no bold, and the stars mean nothing to a reader.
  return words.map((w) => (typeof w === "string" ? w.replace(/\*\*/g, "") : w)).filter(Boolean);
}
export const saidIn = (words: Words): string =>
  words.map((w) => (typeof w === "string" ? w : w.b)).join("");

/** A place in the text for a card. The server puts the card there. */
export type Placed = TextBlock | { t: "place"; part: CardPart };

/**
 * The model's text as blocks. A marker counts only for a part in `parts`, on a line of its own,
 * and once. Every other marker drops out, so text from the web can't place anything else.
 */
export function readBlocks(text: string, parts: ReadonlySet<string>): Placed[] {
  const blocks: Placed[] = [];
  const placed = new Set<string>();
  let lines: string[] = [];
  const close = () => {
    if (lines.length > 0) blocks.push({ t: "p", words: wordsOf(lines.join("\n")) });
    lines = [];
  };
  const item = (t: "ul" | "ol", said: string) => {
    close();
    const last = blocks.at(-1);
    if (last?.t === t) last.items.push(wordsOf(said));
    else blocks.push({ t, items: [wordsOf(said)] });
  };
  for (const raw of withoutLinks(withoutTags(text.replace(/\r\n?/g, "\n"))).split("\n")) {
    const marker = MARKER.exec(raw)?.[1]?.toLowerCase();
    if (marker !== undefined) {
      close();
      if (!parts.has(marker) || placed.has(marker)) continue;
      placed.add(marker);
      blocks.push({ t: "place", part: marker as CardPart });
      continue;
    }
    const line = plainLine(raw.replace(/^\s*(?:>\s?)+/, ""));
    if (line === "") {
      close();
      continue;
    }
    // A rule, a fence or the line under a table's head.
    if (/^(?:[-*_=]\s*){3,}$|^~{3,}/.test(line)) continue;
    const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(line)?.[1];
    const bullet = /^[-*•+]\s+(.+)$/.exec(line)?.[1];
    const number = /^\d{1,3}[.)]\s+(.+)$/.exec(line)?.[1];
    if (heading) {
      close();
      blocks.push({ t: "h", text: heading.replace(/\*\*|__/g, "") });
    } else if (bullet) item("ul", bullet);
    else if (number) item("ol", number);
    else lines.push(line);
    if (blocks.length >= MOST_BLOCKS) break;
  }
  close();
  return withoutLoneHeadings(blocks);
}

/** A heading whose card dropped out says nothing. */
function withoutLoneHeadings(blocks: Placed[]): Placed[] {
  const kept: Placed[] = [];
  for (const block of blocks.toReversed()) {
    const next = kept[0];
    if (block.t === "h" && (next === undefined || next.t === "h")) continue;
    kept.unshift(block);
  }
  return kept;
}

/**
 * A text that ran out of room, up to its last whole paragraph. Null when it has none. A
 * heading at the end goes too, because nothing comes under it.
 */
export function wholeParagraphs(text: string): string | null {
  const at = text.lastIndexOf("\n\n");
  const end = at > 0 ? at : text.lastIndexOf("\n");
  if (end <= 0) return null;
  const kept = text
    .slice(0, end)
    .trimEnd()
    .replace(/(?:\n+#{1,6}[^\n]*)+$/, "")
    .trim();
  return kept && !/^#{1,6}[^\n]*$/.test(kept) ? kept : null;
}
export const STOPS_HERE = "Cody ran out of room, so this brief stops here.";

// ---------------------------------------------------------------- the same in words

export function longDate(ymd: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date(`${ymd}T12:00:00Z`));
}

export const eventWords = (e: Pick<CardEvent, "time" | "title" | "clash" | "allDay">): string =>
  `${e.allDay ? "All day" : e.time}: ${e.title}${e.clash ? ", at the same time as another" : ""}`;
export const choreWords = (c: Pick<CardChore, "title" | "note">): string =>
  c.note ? `${c.title}. ${c.note}` : c.title;
export const planWords = (p: CardPlan, today: string): string => {
  const when = p.on <= today ? "on now" : `${longDate(p.on)}, ${howSoon(today, p.on)}`;
  const left = p.left === 0 ? "Nothing left to do" : `${p.left} of ${p.tasks} tasks left to do`;
  return p.tasks === 0 ? `${p.title}: ${when}` : `${p.title}: ${when}. ${left}`;
};
export const hourWords = (h: CardHour, zone: string): string =>
  `${clockOf(h.at, zone)}: ${h.temperature}°, ${kindWord(h).toLowerCase()}${
    h.chance ? `, ${h.chance}% chance of rain or snow` : ""
  }`;

/** What each card is called once its day is over, so an old evening never looks like tonight. */
const THEN: Partial<Record<CardPart, string>> = {
  chores: "That evening's chores",
  soon: "Due soon then",
  waiting: "Waiting then",
  dinner: "Dinner that evening",
  weather: "The forecast from then",
  tomorrow: "The day after",
  groceries: "The grocery list then",
  plans: "Coming up then",
};

/** What each card is called, on the page and in words. `past` is for a brief that is over. */
export function cardTitle(card: BriefCard, past = false): string {
  if (past) {
    if (card.is === "back" && card.kind === "morning") return "The day before";
    if (card.is === "ideas") return "Ideas from then";
    const then = THEN[card.is];
    if (then) return then;
  }
  switch (card.is) {
    case "events":
      return card.kind === "weekly" ? "The week at a glance" : "The day";
    case "chores":
      return "Tonight's chores";
    case "soon":
      return "Due soon";
    case "waiting":
      return "Waiting to be done";
    case "dinner":
      return "Dinner";
    case "weather":
      return "Weather";
    case "offers":
      return "Plans Cody can help with";
    case "tomorrow":
      return "Tomorrow";
    case "groceries":
      return "Groceries";
    case "plans":
      return "Coming up";
    case "done":
      return "What got done";
    case "back":
      return card.kind === "weekly" ? "The last 7 days" : "Yesterday";
    case "topics":
      return "From the web";
    case "ideas":
      return card.kind === "weekly" ? "Ideas for the week" : "Ideas for today";
    case "fun":
      return FUN_KINDS.find((f) => f.value === card.kind)?.label ?? "Something fun";
  }
}

/** What a card says, for the plain text of a brief: the search, and an older Cody. */
function cardLines(card: BriefCard): string[] {
  const dash = (lines: string[]) => lines.map((l) => `- ${l}`);
  switch (card.is) {
    case "events":
      if (card.days === null) return ["The calendar couldn't be read."];
      return card.kind === "morning"
        ? dash(card.days.flatMap((d) => d.events).map(eventWords))
        : dash(
            card.days
              .filter((d) => d.events.length > 0)
              .map((d) => `${longDate(d.date)}. ${d.events.map(eventWords).join(". ")}`),
          );
    case "chores":
    case "soon":
    case "waiting":
      return dash(card.chores.map(choreWords));
    case "dinner":
      return [
        card.name === null
          ? "Nothing planned."
          : [card.name, card.facts].filter(Boolean).join(", "),
      ];
    case "weather":
      return [card.said];
    case "offers":
      return [card.text];
    case "tomorrow":
      return dash([...(card.events ?? []).map(eventWords), ...card.chores.map(choreWords)]);
    case "groceries":
      return card.items.length > 0 ? [card.items.join(", ")] : ["Nothing to buy."];
    case "plans":
      return dash(card.plans.map((p) => planWords(p, card.date)));
    case "done":
      return dash(card.titles);
    case "back":
      return card.days.map((d) =>
        [
          card.kind === "weekly" ? `${longDate(d.date)}.` : "",
          d.done.length > 0 ? `Done: ${d.done.join(", ")}.` : "",
          d.dinner ? `Dinner planned: ${d.dinner}.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      );
    case "topics":
      return card.topics.map((t) => (t.topic ? `${t.topic}: ${t.text}` : t.text));
    case "ideas":
      return dash(card.ideas);
    case "fun":
      return [card.text];
  }
}

function blockText(b: BriefBlock): string {
  switch (b.t) {
    case "h":
    case "note":
      return b.text;
    case "p":
      return saidIn(b.words);
    case "ul":
      return b.items.map((i) => `- ${saidIn(i)}`).join("\n");
    case "ol":
      return b.items.map((i, n) => `${n + 1}. ${saidIn(i)}`).join("\n");
    case "card":
      return `${cardTitle(b.card)}\n${cardLines(b.card).join("\n")}`;
  }
}

/** A whole brief in plain text. */
export const plainText = (blocks: readonly BriefBlock[]): string =>
  blocks.map(blockText).join("\n\n");

/** The first words somebody wrote, for a line that leads to the brief. */
export function firstWords(brief: { body: string; blocks: BriefBlock[] | null }): string {
  const first = brief.blocks?.find((b) => b.t === "p" || b.t === "ul" || b.t === "ol");
  const said =
    first?.t === "p"
      ? saidIn(first.words)
      : first && "items" in first
        ? saidIn(first.items[0] ?? [])
        : brief.body;
  return said.replace(/\s+/g, " ").trim().slice(0, 160);
}

/** The pages behind a brief, each once. */
export function sourcesIn(blocks: readonly BriefBlock[]): BriefSource[] {
  const all = blocks.flatMap((b) => {
    if (b.t !== "card") return [];
    if (b.card.is === "topics") return b.card.topics.flatMap((t) => t.sources);
    return b.card.is === "fun" ? b.card.sources : [];
  });
  return [...new Map(all.map((s) => [s.url, s])).values()];
}

/** Every piece of text in the blocks, for the never-store guard. */
export function textsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textsIn);
  if (value && typeof value === "object") return Object.values(value).flatMap(textsIn);
  return [];
}
