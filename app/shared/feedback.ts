// Feedback about the app, on its way to becoming issues on GitHub. The issues are public, so
// what is in one must not say who the family is. Both sides use this.

export const FEEDBACK_KINDS = ["bug", "change", "add", "remove"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const KIND_NAMES: Record<FeedbackKind, string> = {
  bug: "Broken",
  change: "Change",
  add: "Add",
  remove: "Remove",
};

/** The part of Cody it is about. Each one is a label on GitHub. */
export const FEEDBACK_AREAS = [
  "frontend",
  "backend",
  "agent",
  "integrations",
  "infra",
  "chores",
  "privacy",
] as const;
export type FeedbackArea = (typeof FEEDBACK_AREAS)[number];

/** Every issue from the app has this label. */
export const FEEDBACK_LABEL = "feedback";
export const WORDS_MAX = 4000;
export const FEEDBACK_TITLE_MAX = 120;
export const BODY_MAX = 3000;
/** One message can ask for several things. */
export const ITEMS_MAX = 5;

/** One issue, before it is sent. */
export interface FeedbackItem {
  kind: FeedbackKind;
  area: FeedbackArea | null;
  title: string;
  body: string;
  /** The open issue that asks for the same. Then this goes under it as a comment. */
  sameAs: number | null;
}

export interface FeedbackDraft {
  items: FeedbackItem[];
  /** Cody couldn't sort it, so these are the person's own words. */
  plain: boolean;
}

/** Where somebody was when they wrote it. It has no name, no id and no address in it. */
export interface FeedbackPlace {
  page: string;
  theme: string;
  screen: "phone" | "computer";
}

export interface FeedbackSent {
  title: string;
  /** Null while it still waits for GitHub. */
  url: string | null;
}

export const labelsFor = ({ kind, area }: Pick<FeedbackItem, "kind" | "area">): string[] => [
  FEEDBACK_LABEL,
  kind === "bug" ? "bug" : "enhancement",
  ...(area ? [area] : []),
];

/**
 * Text that does nothing on GitHub but be read: no picture, no hidden comment, and no @ that
 * sends somebody a message.
 */
export const inert = (text: string): string =>
  text
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .replace(/!\[/g, "[")
    .replace(/@(?=[\w-])/g, "")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordOf = (name: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, "gu");

/** An email address or a phone number, which no issue needs. */
const CONTACT =
  /[\w.+-]+@[\w-]+(\.[\w-]+)+|(?<!\d)(\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)/g;
export const hasContact = (text: string): boolean => text.search(CONTACT) >= 0;
export const withoutContact = (text: string): string => text.replace(CONTACT, "(left out)");

/** The names that a text still has in it. */
export const namesIn = (text: string, names: readonly string[]): string[] =>
  names.filter((name) => wordOf(name).test(text));
/** The same text with "someone" for each name, and "Someone" where a sentence starts. */
export const withoutNames = (text: string, names: readonly string[]): string =>
  names.reduce(
    (so, name) =>
      so.replace(wordOf(name), (_, at: number) =>
        /(^|[.!?]\s+|\n)$/.test(so.slice(0, at)) ? "Someone" : "someone",
      ),
    text,
  );

/** Words that stand before 's in a title and aren't anybody's name. */
const NOT_NAMES = new Set(
  "Baby,Boy,Cat,Child,Children,Dad,Day,Dog,Everybody,Everyone,Family,Father,Girl,Grandma,Grandpa,Kid,Mom,Mother,Mr,Mrs,New,Patrick,President,Someone,That,There,Today,Tomorrow,Tonight,Valentine,Veteran,Week,What,Who,Year".split(
    ",",
  ),
);
/** The names in titles such as "Wash Robin's bottles". */
export const ownersIn = (titles: readonly string[]): string[] => [
  ...new Set(
    titles
      .flatMap((t) => [...t.matchAll(/(?<!\p{L})(\p{Lu}\p{Ll}+)['’]s(?!\p{L})/gu)])
      .map((m) => m[1] as string)
      .filter((name) => !NOT_NAMES.has(name)),
  ),
];
