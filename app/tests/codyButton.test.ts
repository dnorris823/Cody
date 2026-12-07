// Every action that runs Cody shows the spark (issue 136).

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CodyButton, CodyLegend, usesCody } from "../src/components/ui.tsx";

const html = (props: Parameters<typeof CodyButton>[0]) =>
  renderToStaticMarkup(createElement(CodyButton, props));

describe("usesCody", () => {
  it("adds the marker to the end", () => {
    expect(usesCody("Send")).toBe("Send (uses Cody)");
  });

  it("doesn't add it twice", () => {
    expect(usesCody("Send (uses Cody)")).toBe("Send (uses Cody)");
  });
});

describe("CodyButton", () => {
  it("shows the spark, the tint and the label", () => {
    const out = html({ label: "Sort it out", className: "primary" });
    expect(out).toContain('class="primary cody"');
    expect(out).toContain('class="spark"');
    expect(out).toContain(">Sort it out</button>");
  });

  it("says it uses Cody in its name and its tooltip", () => {
    const out = html({ label: "Send" });
    expect(out).toContain('aria-label="Send (uses Cody)"');
    expect(out).toContain('title="Send (uses Cody)"');
  });

  it("keeps a longer tooltip and still marks it", () => {
    const out = html({ label: "Ask Cody", title: "Cody proposes the steps" });
    expect(out).toContain('aria-label="Ask Cody (uses Cody)"');
    expect(out).toContain('title="Cody proposes the steps (uses Cody)"');
  });

  it("passes plain button props through", () => {
    const out = html({ label: "Send", type: "submit", disabled: true, children: "→" });
    expect(out).toContain('type="submit"');
    expect(out).toContain("disabled");
    expect(out).toContain(">→</button>");
  });

  it("is a plain button, not a submit, unless asked", () => {
    expect(html({ label: "Ask Cody" })).toContain('type="button"');
  });
});

describe("CodyLegend", () => {
  it("explains the spark in one line", () => {
    const out = renderToStaticMarkup(createElement(CodyLegend));
    expect(out).toContain('class="spark"');
    expect(out).toContain("Buttons with the spark ask Cody");
  });
});

// Each route that runs the agent, and the one component allowed to call it.
// A new call to one of these routes needs a CodyButton and an entry here.
const AGENT_CALLS = [
  { file: "src/components/ChatWidget.tsx", call: '"/api/chat"' },
  { file: "src/components/TellCody.tsx", call: '"POST", "/chores/tell",' },
  { file: "src/components/ChoreSteps.tsx", call: "/breakdown`" },
];

describe("every component that runs Cody", () => {
  for (const { file, call } of AGENT_CALLS) {
    it(`${file} marks its button`, () => {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      expect(source).toContain(call);
      expect(source).toContain("<CodyButton");
    });
  }
});
