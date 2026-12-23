// What the type ball strikes next. Cody's answer arrives as text with **bold**
// and [links](url) in it. The printer goes a word at a time, so a word never
// jumps to the next line half typed, and a mark never shows as asterisks.

/** One word, one mark, or one gap, and where it ends in the text. */
export interface Unit {
  end: number;
  /** How many letters the ball strikes for it. */
  letters: number;
}

const UNIT = /\*\*|\[([^\]\n]*)\]\(\S*?\)|\s+|(?:(?!\*\*|\[[^\]\n]*\]\()\S)+/g;

/** A link still arriving. Past this length it is only a bracket, so print it. */
const LINK_WAIT = 400;

/** How much of a text that is still arriving can print, so nothing prints by half. */
export function ready(text: string, ended: boolean): number {
  if (ended) return text.length;
  // The last word may still grow.
  let end = text.search(/\S+$/);
  if (end === -1) end = text.length;
  const link = text.lastIndexOf("[");
  if (link !== -1 && link < end && text.length - link < LINK_WAIT) {
    const rest = text.slice(link);
    if (/^\[[^\]\n]*(\]?|\]\(\S*)$/.test(rest)) end = link;
  }
  return end;
}

export function units(text: string): Unit[] {
  const list: Unit[] = [];
  for (const m of text.matchAll(UNIT)) {
    const [all, label] = m;
    const letters = all === "**" || !all.trim() ? 0 : (label ?? all).length;
    list.push({ end: m.index + all.length, letters });
  }
  return list;
}

/** The text up to a unit, with an open **bold** closed again. */
export function upTo(text: string, end: number): string {
  const part = text.slice(0, end);
  const line = part.slice(part.lastIndexOf("\n") + 1);
  const marks = line.split("**").length - 1;
  if (marks % 2 === 0) return part;
  return part.endsWith("**") ? part.slice(0, -2) : `${part.trimEnd()}**`;
}

/** Letters a second. It speeds up with what is waiting, so it is never far behind. */
export const speed = (waiting: number): number => Math.max(110, waiting / 0.9);

/** A title as holes in a punched card, in the card code of the time. One column a letter. */
export function punches(title: string): string {
  return [...title.toUpperCase()]
    .flatMap((ch, col) => {
      const n = ch.charCodeAt(0) - 65;
      if (n < 0 || n > 25) return [];
      const [zone, digit] = n < 9 ? [0, n + 1] : n < 18 ? [1, n - 8] : [2, n - 16];
      return [zone, digit + 2].map((row) => `M${6 + col * 11} ${row * 7 + 1}h5v5h-5z`);
    })
    .join("");
}
