// Voice typing and the composer's model chip (issue 184).

import { describe, expect, it } from "vitest";
import { choiceParts } from "../shared/chatModels.ts";
import { dictationError, joinSpoken, transcriptOf } from "../src/lib/dictation.ts";

const results = (...parts: string[]) =>
  Object.assign(
    parts.map((transcript) => Object.assign([{ transcript }], { isFinal: true })),
    { length: parts.length },
  );

describe("voice typing", () => {
  it("joins every result the browser heard", () => {
    expect(transcriptOf(results("take out", " the  bins"))).toBe("take out the bins");
    expect(transcriptOf(results())).toBe("");
  });

  it("adds spoken words after what was typed, with one space", () => {
    expect(joinSpoken("", "hello")).toBe("hello");
    expect(joinSpoken("Remind me", "to call")).toBe("Remind me to call");
    expect(joinSpoken("Remind me ", "to call")).toBe("Remind me to call");
    expect(joinSpoken("Remind me", "")).toBe("Remind me");
  });

  it("stays quiet when nobody spoke or the person stopped it", () => {
    expect(dictationError("no-speech")).toBeNull();
    expect(dictationError("aborted")).toBeNull();
  });

  it("explains a refused microphone in plain words", () => {
    expect(dictationError("not-allowed")).toMatch(/microphone/);
    expect(dictationError("something-new")).toMatch(/Try again/);
  });
});

describe("the model chip", () => {
  it("shows the model and the thinking level apart", () => {
    expect(choiceParts("claude-opus-5-5", "high")).toEqual({ model: "Opus", thinking: "High" });
    expect(choiceParts("claude-haiku-5-5", "off")).toEqual({
      model: "Haiku",
      thinking: "No thinking",
    });
  });
});
