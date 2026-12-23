// Listening to a long conversation (issue 110), with a fake speech engine that
// behaves as Chrome on Android and Safari on iPhone do. Invented words only.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Recognition, RecognitionClass, ResultEvent } from "../src/lib/dictation.ts";
import { Listener, type ListenerState, parts, SpeechLog } from "../src/lib/listening.ts";

const results = (...lines: string[]) =>
  Object.assign(
    lines.map((transcript) => Object.assign([{ transcript }], { isFinal: true })),
    { length: lines.length },
  ) as unknown as ResultEvent["results"];

describe("parts", () => {
  it("keeps each stretch of speech on its own", () => {
    expect(parts(results("we got the leaves done", " and the gate"))).toEqual([
      "we got the leaves done",
      "and the gate",
    ]);
  });

  it("folds an older Chrome's growing guesses into one", () => {
    expect(parts(results("take", "take out", "Take out the bins", "and", "and mop"))).toEqual([
      "Take out the bins",
      "and mop",
    ]);
  });
});

describe("SpeechLog", () => {
  it("puts each stretch on a line, across sessions", () => {
    const log = new SpeechLog("typed first");
    log.heard(results("last week was"));
    log.heard(results("last week was good", "the leaves are done"));
    log.ended();
    log.heard(results("now the bins"));
    expect(log.text()).toBe("typed first\nlast week was good\nthe leaves are done\nnow the bins");
  });

  it("keeps words the engine only guessed at when a session ended", () => {
    const log = new SpeechLog();
    log.heard(results("call the plum"));
    log.ended();
    expect(log.text()).toBe("call the plum");
  });

  it("lets a guess correct itself", () => {
    const log = new SpeechLog();
    log.heard(results("wreck a nice beach"));
    log.heard(results("recognise speech"));
    log.heard(results("recognise speech is hard"));
    // Half as many words is a new guess to it. The words before stay, so none are lost.
    expect(log.text()).toContain("recognise speech is hard");
    const small = new SpeechLog();
    small.heard(results("their coming on"));
    small.heard(results("they're coming on Sunday"));
    expect(small.text()).toBe("they're coming on Sunday");
  });

  it("keeps what it had when Safari starts its guess again after a pause", () => {
    const log = new SpeechLog();
    log.heard(results("we need to buy a gift for the party"));
    log.heard(results("and"));
    log.heard(results("and on Tuesday the bins"));
    expect(log.text()).toBe("we need to buy a gift for the party\nand on Tuesday the bins");
  });

  it("doesn't repeat it when Safari then gives the whole session again", () => {
    const log = new SpeechLog();
    log.heard(results("we need to buy a gift for the party"));
    log.heard(results("and"));
    log.heard(results("We need to buy a gift for the party and on Tuesday the bins"));
    expect(log.text()).toBe("We need to buy a gift for the party and on Tuesday the bins");
  });

  it("drops the last line when a new session opens by repeating it", () => {
    const log = new SpeechLog();
    log.heard(results("Sam takes the bins"));
    log.ended();
    log.heard(results("sam takes the bins"));
    log.heard(results("sam takes the bins", "and I mop"));
    expect(log.text()).toBe("Sam takes the bins\nand I mop");
  });

  it("puts new words after a change by hand, and keeps the change", () => {
    const log = new SpeechLog();
    log.heard(results("sam takes the beans"));
    log.edit("Sam takes the bins");
    log.heard(results("sam takes the beans on Tuesday", "and I mop"));
    expect(log.text()).toBe("Sam takes the bins on Tuesday\nand I mop");
    log.ended();
    log.edit("");
    log.heard(results("start again"));
    expect(log.text()).toBe("start again");
  });
});

class FakeSpeech implements Recognition {
  static made: FakeSpeech[] = [];
  static refuse = false;
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: Recognition["onresult"] = null;
  onerror: Recognition["onerror"] = null;
  onend: Recognition["onend"] = null;
  stopped = false;
  constructor() {
    FakeSpeech.made.push(this);
  }
  start() {
    if (FakeSpeech.refuse) throw new Error("already started");
  }
  stop() {
    this.stopped = true;
  }
  abort() {
    this.stopped = true;
  }
  say(...lines: string[]) {
    this.onresult?.({ results: results(...lines) });
  }
}
const last = () => FakeSpeech.made.at(-1) as FakeSpeech;

describe("Listener", () => {
  let text = "";
  let state: ListenerState;
  let listener: Listener;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("document", { visibilityState: "visible" });
    vi.stubGlobal("navigator", { language: "en-US" });
    FakeSpeech.made = [];
    FakeSpeech.refuse = false;
    text = "";
    listener = new Listener({
      text: "",
      make: () => FakeSpeech as unknown as RecognitionClass,
      onText: (t) => {
        text = t;
      },
      onState: (s) => {
        state = s;
      },
    });
  });
  afterEach(() => {
    listener.destroy();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks for one long session with the words as they come", () => {
    listener.start();
    expect(last().continuous).toBe(true);
    expect(last().interimResults).toBe(true);
    expect(state).toEqual({ on: true, error: null });
  });

  it("starts again when the browser ends a session, for as long as it takes", () => {
    listener.start();
    for (let i = 0; i < 40; i++) {
      last().say(`line ${i}`);
      vi.advanceTimersByTime(15_000);
      last().onend?.();
      vi.advanceTimersByTime(500);
    }
    expect(FakeSpeech.made).toHaveLength(41);
    expect(text.split("\n")).toHaveLength(40);
    expect(state.on).toBe(true);
  });

  it("carries on after silence, which is not a failure", () => {
    listener.start();
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(6000);
      last().onerror?.({ error: "no-speech" });
      last().onend?.();
      vi.advanceTimersByTime(500);
    }
    expect(state.on).toBe(true);
    expect(FakeSpeech.made).toHaveLength(11);
  });

  it("stops for good when the microphone is refused, and says why", () => {
    listener.start();
    last().onerror?.({ error: "not-allowed" });
    last().onend?.();
    vi.advanceTimersByTime(10_000);
    expect(FakeSpeech.made).toHaveLength(1);
    expect(state.on).toBe(false);
    expect(state.error).toMatch(/microphone/);
  });

  it("asks for a tap when a phone refuses to carry on by itself", () => {
    listener.start();
    last().say("so far so good");
    vi.advanceTimersByTime(60_000);
    last().onend?.();
    vi.advanceTimersByTime(500);
    last().onerror?.({ error: "not-allowed" });
    last().onend?.();
    expect(state).toEqual({ on: false, error: expect.stringMatching(/Tap to start again/) });
  });

  it("waits longer each time a session won't run, then gives up", () => {
    FakeSpeech.refuse = true;
    listener.start();
    vi.advanceTimersByTime(60_000);
    expect(state.on).toBe(false);
    expect(state.error).toMatch(/type instead/);
    expect(FakeSpeech.made).toHaveLength(6);
  });

  it("keeps the last words when someone pauses, and doesn't start again", () => {
    listener.start();
    last().say("and that's");
    listener.pause();
    last().say("and that's everything");
    last().onend?.();
    vi.advanceTimersByTime(10_000);
    expect(text).toBe("and that's everything");
    expect(FakeSpeech.made).toHaveLength(1);
    expect(state.on).toBe(false);
  });

  it("waits for the last words at the end, and not for ever", async () => {
    listener.start();
    last().say("buy");
    const finished = listener.finish();
    last().say("buy milk");
    last().onend?.();
    expect(await finished).toBe("buy milk");

    listener.start();
    last().say("and bread");
    const stuck = listener.finish();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await stuck).toBe("buy milk\nand bread");
  });

  it("stops on a hidden page and starts a new session when it comes back", () => {
    listener.start();
    last().say("before the call");
    vi.stubGlobal("document", { visibilityState: "hidden" });
    listener.visible(false);
    expect(last().stopped).toBe(true);
    // Safari may never say that the old session ended.
    vi.stubGlobal("document", { visibilityState: "visible" });
    listener.visible(true);
    expect(FakeSpeech.made).toHaveLength(2);
    last().say("after the call");
    expect(text).toBe("before the call\nafter the call");
  });

  it("stays paused when the page comes back", () => {
    listener.start();
    listener.pause();
    listener.visible(false);
    listener.visible(true);
    expect(FakeSpeech.made).toHaveLength(1);
  });
});
