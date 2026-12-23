// Listening to a long conversation (issue 110). `dictation.ts` hears one sentence
// for the chat box. This hears ten minutes or more, through pauses.
//
// The browsers end a session by themselves, so this starts the next one. What
// each does comes from its own source code, read in December 2026:
//
// - Chrome on Android (SpeechRecognitionImpl.java) keeps a continuous session open
//   through 5 minutes of quiet, and gives each stretch of speech as its own final
//   result. Older versions marked every guess as final, so one sentence came as
//   "take", "take out", "take out the bins". `parts` folds those into one.
// - Safari (SpeechRecognition.cpp) keeps the final results of a session and puts
//   the current guess after them. Its recognizer can start a guess again from
//   nothing after a pause, so `SpeechLog` keeps the words it had. Hiding the page
//   ends the session.
// - On iOS 27, a second session can hear nothing at all, with no error and no end
//   (WebKit bug 321436). Continuous sessions keep restarts rare, and `quiet` tells
//   the person when nothing has come for a while.

import { useEffect, useRef, useState } from "react";
import {
  dictationError,
  type Recognition,
  type RecognitionClass,
  type ResultEvent,
  recognitionClass,
} from "./dictation.ts";

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean);
/** Words as they compare: browsers change the case and the punctuation as they go. */
const plain = (text: string) =>
  wordsIn(text)
    .map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);

const startsWith = (long: string[], short: string[]) =>
  short.length > 0 && short.length <= long.length && short.every((w, i) => long[i] === w);

/** Each stretch of speech in a session, without the repeats of an older Chrome. */
export function parts(results: ResultEvent["results"]): string[] {
  const out: string[] = [];
  for (let i = 0; i < results.length; i++) {
    const text = wordsIn(results[i]?.[0]?.transcript ?? "").join(" ");
    if (!text) continue;
    const last = out.at(-1);
    if (last !== undefined && startsWith(plain(text), plain(last))) out[out.length - 1] = text;
    else out.push(text);
  }
  return out;
}

/** A guess this short after one this long is a new guess, not a correction. */
const LONG_ENOUGH = 4;

/**
 * Everything heard so far, across sessions, and what the person changed by hand.
 * Each stretch of speech gets its own line.
 */
export class SpeechLog {
  /** The text box as it was at the last change by hand. */
  private base: string;
  /** Heard and settled. */
  private said: string[] = [];
  /** What the session that is running has heard. It can still change. */
  private live: string[] = [];
  /** Where in `said` the running session began. */
  private start = 0;
  /** How many of the words heard are part of `base` already. */
  private used = 0;

  constructor(text = "") {
    this.base = text;
  }

  heard(results: ResultEvent["results"]): void {
    let now = parts(results);
    if (now.length === 0) return;
    const count = (lines: string[]) => plain(lines.join(" ")).length;
    const settled = this.said.slice(this.start);
    // It gave the whole session again after all, so what was kept from it goes.
    if (settled.length > 0 && startsWith(plain(now.join(" ")), plain(settled.join(" ")))) {
      this.said.length = this.start;
    } else if (count(this.live) >= LONG_ENOUGH && count(now) * 2 <= count(this.live)) {
      this.said.push(...this.live);
    }
    // A new session can open with the last thing the one before it heard.
    const before = this.start > 0 ? plain(this.said[this.start - 1] ?? "") : [];
    const first = plain(now[0] ?? "");
    if (first.length >= 3 && first.length === before.length && startsWith(first, before)) {
      now = now.slice(1);
    }
    this.live = now;
  }

  /** The session is over. What it heard stays. */
  ended(): void {
    this.said.push(...this.live);
    this.live = [];
    this.start = this.said.length;
  }

  /** The person changed the text by hand. New words go after it. */
  edit(text: string): void {
    this.base = text;
    this.used = [...this.said, ...this.live].reduce((n, line) => n + wordsIn(line).length, 0);
  }

  text(): string {
    let skip = this.used;
    let cut = false;
    const fresh: string[] = [];
    for (const line of [...this.said, ...this.live]) {
      const words = wordsIn(line);
      if (skip >= words.length) {
        skip -= words.length;
        continue;
      }
      // An edit in the middle of a sentence: the rest of it follows on.
      if (skip > 0) cut = true;
      fresh.push(words.slice(skip).join(" "));
      skip = 0;
    }
    if (fresh.length === 0) return this.base;
    const joint = this.base === "" || /\s$/.test(this.base) ? "" : cut ? " " : "\n";
    return this.base + joint + fresh.join("\n");
  }
}

/** Codes after which another try can't work until the person does something. */
const STUCK = ["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"];
const RESTART_MS = 300;
const RESTART_MAX_MS = 5000;
/** A session that ends sooner than this, with nothing heard, didn't work. */
const TOO_SHORT_MS = 2000;
const MAX_FAILS = 6;
/** How long to wait for the last words after a stop. Safari can keep quiet for good. */
const LAST_WORDS_MS = 1500;

export interface ListenerState {
  /** The person wants it to listen. It can be between two sessions. */
  on: boolean;
  error: string | null;
}

/** Runs one session after another until someone pauses it. No React in here, for the tests. */
export class Listener {
  private rec: Recognition | null = null;
  private on = false;
  private error: string | null = null;
  private fails = 0;
  private startedAt = 0;
  private words = false;
  /** It has worked since the page opened, so a refusal now isn't about permission. */
  private worked = false;
  private problem: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private waiting: Array<() => void> = [];
  private readonly make: () => RecognitionClass | null;
  private readonly changed: (state: ListenerState) => void;
  private readonly heard: (text: string) => void;
  private log: SpeechLog;

  constructor(options: {
    text: string;
    make: () => RecognitionClass | null;
    onText: (text: string) => void;
    onState: (state: ListenerState) => void;
  }) {
    this.log = new SpeechLog(options.text);
    this.make = options.make;
    this.heard = options.onText;
    this.changed = options.onState;
  }

  private tell() {
    this.changed({ on: this.on, error: this.error });
  }

  start(): void {
    if (this.on) return;
    this.on = true;
    this.error = null;
    this.fails = 0;
    this.begin();
    this.tell();
  }

  /** Stop, and keep the words that are still on their way. */
  pause(): void {
    this.on = false;
    clearTimeout(this.timer);
    this.rec?.stop();
    this.tell();
  }

  /** Pause, and wait for the last words. */
  async finish(): Promise<string> {
    this.pause();
    if (this.rec) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, LAST_WORDS_MS);
        this.waiting.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
      this.letGo();
    }
    return this.log.text();
  }

  /** The text box changed by hand. */
  edit(text: string): void {
    this.log.edit(text);
  }

  /** The page went away or came back. Phones end a session on a hidden page. */
  visible(shown: boolean): void {
    if (!this.on) return;
    clearTimeout(this.timer);
    if (shown) {
      // A session from before may never say it ended.
      this.letGo();
      this.fails = 0;
      this.begin();
    } else {
      this.rec?.stop();
    }
  }

  destroy(): void {
    this.on = false;
    clearTimeout(this.timer);
    this.letGo();
  }

  /** Drop the session that is running. What it heard stays. */
  private letGo() {
    const { rec } = this;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    this.rec = null;
    this.log.ended();
    try {
      rec.abort();
    } catch {
      // It had stopped already.
    }
  }

  private begin() {
    const Class = this.make();
    if (!Class || this.rec) return;
    const rec = new Class();
    rec.lang = navigator.language || "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      this.words = true;
      this.worked = true;
      this.log.heard(e.results);
      this.heard(this.log.text());
    };
    rec.onerror = (e) => {
      this.problem = e.error;
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      this.rec = null;
      this.log.ended();
      for (const done of this.waiting.splice(0)) done();
      this.next();
    };
    this.words = false;
    this.problem = null;
    this.startedAt = Date.now();
    this.rec = rec;
    try {
      rec.start();
    } catch {
      this.rec = null;
      this.next();
    }
  }

  /** After a session: start another, or give up and say why. */
  private next() {
    if (!this.on) return;
    const { problem } = this;
    if (problem !== null && STUCK.includes(problem)) {
      this.stopWith(
        this.worked && problem.endsWith("not-allowed")
          ? "Your phone stopped Cody from listening. Tap to start again."
          : dictationError(problem),
      );
      return;
    }
    const failed = !this.words && Date.now() - this.startedAt < TOO_SHORT_MS;
    this.fails = failed ? this.fails + 1 : 0;
    if (this.fails >= MAX_FAILS) {
      this.stopWith(
        problem === "network"
          ? dictationError(problem)
          : "Voice typing keeps stopping here. Tap to try again, or type instead.",
      );
      return;
    }
    // The page comes back through `visible`.
    if (document.visibilityState === "hidden") return;
    const wait = Math.min(RESTART_MAX_MS, RESTART_MS * 2 ** this.fails);
    this.timer = setTimeout(() => this.begin(), wait);
  }

  private stopWith(error: string | null) {
    this.on = false;
    this.error = error;
    this.tell();
  }
}

/** With no words for this long, say so. Two people planning don't stay quiet. */
const QUIET_MS = 30_000;

/** Listen into a text box. `onText` gets the whole text each time words arrive. */
export function useListening(initial: string, onText: (text: string) => void) {
  const [state, setState] = useState<ListenerState>({ on: false, error: null });
  const [quiet, setQuiet] = useState(false);
  const report = useRef(onText);
  report.current = onText;
  const lastWords = useRef(0);
  const [first] = useState(initial);
  const listener = useRef<Listener | null>(null);

  useEffect(() => {
    const made = new Listener({
      text: first,
      make: recognitionClass,
      onText: (text) => {
        lastWords.current = Date.now();
        setQuiet(false);
        report.current(text);
      },
      onState: setState,
    });
    listener.current = made;
    const follow = () => made.visible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", follow);
    return () => {
      document.removeEventListener("visibilitychange", follow);
      made.destroy();
    };
  }, [first]);

  useEffect(() => {
    setQuiet(false);
    if (!state.on) return;
    lastWords.current = Date.now();
    const timer = setInterval(() => setQuiet(Date.now() - lastWords.current > QUIET_MS), 5000);
    return () => clearInterval(timer);
  }, [state.on]);

  return {
    supported: recognitionClass() !== null,
    ...state,
    quiet,
    start: () => listener.current?.start(),
    pause: () => listener.current?.pause(),
    finish: async () => (await listener.current?.finish()) ?? first,
    edit: (text: string) => listener.current?.edit(text),
  };
}

/**
 * Keep the screen on while `active`. The browser lets go when the page is hidden,
 * so this asks again when it comes back. Does nothing where it isn't supported.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) void got.release();
        else lock = got;
      } catch {
        // Low battery, or a phone that says no. The reset still works.
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [active]);
}
