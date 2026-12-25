// Reads what somebody typed on the grocery list, such as "milk, eggs and 2 lb chicken".
// Plain rules on the device. It asks no model, so it works with no signal.

import { endsInGrocery, plainWords } from "./grocerySections.ts";

export interface ReadGrocery {
  name: string;
  /** "2 lb", "1 dozen" or "". */
  amount: string;
  /** Null for any store. */
  storeId: number | null;
}

/** Names with an "and" in them, which are one thing. */
const ONE_THING = [
  "mac and cheese",
  "mac & cheese",
  "macaroni and cheese",
  "half and half",
  "half & half",
  "peanut butter and jelly",
  "cookies and cream",
  "bread and butter pickles",
  "pork and beans",
  "sour cream and onion chips",
  "salt and vinegar chips",
  "shampoo and conditioner in one",
];

const UNIT =
  "lbs?|pounds?|oz|ounces?|kg|g|grams?|ml|l|liters?|litres?|qts?|quarts?|pts?|pints?|gal|gallons?|cups?|tbsp|tsp|dozen|packs?|pks?|packets?|bags?|boxe?s?|cans?|jars?|bottles?|cartons?|bunch(?:es)?|heads?|loaf|loaves|rolls?|slices?|sticks?|tubs?|cases?|pieces?|bars?|ct|count";
const NUMBER = "\\d+ \\d/\\d|\\d+(?:[.,]\\d+)?(?:\\s?/\\s?\\d+)?";
const WORD_NUMBER: Record<string, string> = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  twelve: "12",
  half: "1/2",
  couple: "2",
};
const COUNT = `${NUMBER}|${Object.keys(WORD_NUMBER).join("|")}`;

/** "2 lb chicken", "a dozen eggs", "3 avocados", "2x yogurt". Never "2% milk" or "7up". */
const FIRST = new RegExp(
  `^(?:an? )?(${COUNT})(?:\\s?-?(${UNIT})\\b\\.?|\\s?x(?=\\s)|(?=\\s))(?: of)?\\s+(?=\\S)`,
  "i",
);
/** "a dozen eggs", "a bag of rice". The unit has to be there. */
const ONE_UNIT = new RegExp(`^an? (${UNIT})(?: of)?\\s+(?=\\S)`, "i");
/** "Chicken 2 lb", "milk x2", "milk (2)", "eggs 1 dozen". A bare number at the end is a name. */
const LAST = new RegExp(
  `\\s+(?:\\((${COUNT})\\s?(${UNIT})?\\)|x\\s?(\\d+)|(${COUNT})\\s?(${UNIT})\\.?)$`,
  "i",
);

const plainNumber = (word: string) => WORD_NUMBER[word.toLowerCase()] ?? word.replace(/\s/g, " ");
const together = (count: string | undefined, unit: string | undefined) =>
  [count && plainNumber(count), unit?.toLowerCase()].filter(Boolean).join(" ");

const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** One item: its name and how much. */
export function readItem(
  text: string,
  stores: ReadonlyArray<{ id: number; name: string }> = [],
  /** Leaves the first letter as it is, for a name in the middle of a line. */
  asTyped = false,
): ReadGrocery | null {
  let rest = text.replace(/\s+/g, " ").trim();
  let storeId: number | null = null;
  // The longest name first, so "Corner Market East" wins over "Corner Market".
  for (const store of [...stores].sort((a, b) => b.name.length - a.name.length)) {
    const said = new RegExp(`\\s+(?:from|at) (?:the )?${escaped(store.name)}$`, "i");
    if (!said.test(rest)) continue;
    rest = rest.replace(said, "");
    storeId = store.id;
    break;
  }
  let amount = "";
  const first = /^half (?:and|&) half/i.test(rest) ? null : rest.match(FIRST);
  const one = first ? null : rest.match(ONE_UNIT);
  if (first && !/^0+$/.test(first[1] ?? "")) {
    amount = together(first[1], first[2]);
    rest = rest.slice(first[0].length);
  } else if (one) {
    amount = together("1", one[1]);
    rest = rest.slice(one[0].length);
  } else {
    const last = rest.match(LAST);
    if (last?.index) {
      amount = together(last[1] ?? last[3] ?? last[4], last[2] ?? last[5]);
      rest = rest.slice(0, last.index);
    }
  }
  const name = rest.replace(/^(?:an?|some|more) (?=\S)/i, "").replace(/^[\s.\-*•]+|[\s.;:]+$/g, "");
  if (!/[\p{L}\p{N}]/u.test(name)) return null;
  return {
    name: (asTyped ? name : capital(name)).slice(0, 100),
    amount: amount.slice(0, 40),
    storeId,
  };
}

/** Where one item ends and the next begins. */
function pieces(text: string, whole: readonly string[]): string[] {
  let line = text;
  const kept: string[] = [];
  const names = [...ONE_THING, ...whole.filter((n) => /[,&]| and /i.test(n))];
  for (const name of names.sort((a, b) => b.length - a.length)) {
    line = line.replace(new RegExp(`(?<![\\p{L}])${escaped(name)}(?![\\p{L}])`, "giu"), (found) => {
      kept.push(found);
      return `\u0001${kept.length - 1}\u0001`;
    });
  }
  return line
    .split(/\n|;|,(?!\d)|\s+(?:and|&|plus)\s+/i)
    .map((piece) =>
      piece
        .replace(/^\s*(?:and|&|plus)\s+/i, "")
        // biome-ignore lint/suspicious/noControlCharactersInRegex: marks a name that was put aside
        .replace(/\u0001(\d+)\u0001/g, (_, n) => kept[Number(n)] ?? ""),
    )
    .filter((piece) => piece.trim() !== "");
}

const ASKS =
  /^\s*(?:please\s+)?(?:(?:we|i)(?:'re| are|'m| am)? (?:need|out of|low on)|buy|get|grab|pick up|add)\s+/i;
const TO_LIST =
  /\s+(?:to|on) (?:the |our |my )?(?:grocery|groceries|shopping)(?: list)?\s*[.!]?\s*$/i;

/**
 * Every item in what somebody typed. `whole` has names with an "and" or a comma that the
 * family bought before, so they stay one thing.
 */
export function readGroceries(
  text: string,
  stores: ReadonlyArray<{ id: number; name: string }> = [],
  whole: readonly string[] = [],
): ReadGrocery[] {
  const said = TO_LIST.test(text) ? text.replace(TO_LIST, "").replace(/^\s*put\s+/i, "") : text;
  return pieces(said.replace(ASKS, ""), whole)
    .map((piece) => readItem(piece, stores))
    .filter((item) => item !== null);
}

/**
 * The items in a line of the Add box, or none when it isn't about groceries. "Buy milk" and
 * "milk, eggs" are. "Fix the sink" isn't. The box only offers the list, so a chore called
 * "Buy milk" is as easy to add as before.
 */
export function groceriesIn(
  text: string,
  stores: ReadonlyArray<{ id: number; name: string }> = [],
  bought: readonly string[] = [],
): ReadGrocery[] {
  const items = readGroceries(text, stores, bought);
  if (TO_LIST.test(text)) return items;
  const before = new Set(bought.map((name) => plainWords(name).join(" ")));
  const known = (name: string) =>
    plainWords(name).length <= 4 && (before.has(plainWords(name).join(" ")) || endsInGrocery(name));
  // "Buy" leaves no doubt about most of the line. Without it every item has to be known.
  const enough = ASKS.test(text) ? 1 : items.length;
  const count = items.filter((i) => known(i.name)).length;
  if (items.length === 0 || count < enough) return [];
  // "Clean the oven" and "wash the apples" start with something to do.
  return ASKS.test(text) || !STARTS_WITH_A_JOB.test(text.trim()) ? items : [];
}

const STARTS_WITH_A_JOB =
  /^(?:clean|wash|wipe|scrub|cook|make|bake|put|take|throw|fold|empty|fill|refill|restock|check|call|book|return|fix|move|sort|water|feed|change|replace|order|pack|unpack|run|start|do|prep|chop|cut|peel|freeze|defrost|thaw|drop|bring|send|organi[sz]e|cancel|find|ask|plan|mop|sweep|vacuum|dust|load|unload|walk|give|set|open|close|turn|clear|tidy)\b/i;
