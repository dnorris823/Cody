// The spark marks every button that runs Cody and costs money (issue 136).

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CODY_LEGEND, CodyButton, CodyLegend } from "../src/components/ui.tsx";

const render = (props: Parameters<typeof CodyButton>[0]) =>
  renderToStaticMarkup(createElement(CodyButton, props));

describe("CodyButton", () => {
  it("ends its accessible name and tooltip in (uses Cody)", () => {
    const html = render({ label: "Sort it out", children: "Sort it out" });
    expect(html).toContain('aria-label="Sort it out (uses Cody)"');
    expect(html).toContain('title="Sort it out (uses Cody)"');
  });

  it("shows the spark and the shared tint", () => {
    const html = render({ label: "Send" });
    expect(html).toContain('class="cody-button primary"');
    expect(html).toContain("<svg");
    expect(render({ label: "Ask Cody", kind: "small", className: "x" })).toContain(
      'class="cody-button small x"',
    );
  });

  it("is a plain button unless told to submit", () => {
    expect(render({ label: "Ask Cody" })).toContain('type="button"');
    expect(render({ label: "Send", type: "submit" })).toContain('type="submit"');
  });

  it("does not use a coin or dollar sign, because chores pay points", () => {
    expect(render({ label: "Send" })).not.toContain("$");
    expect(CODY_LEGEND).not.toContain("$");
    expect(renderToStaticMarkup(createElement(CodyLegend))).toContain(CODY_LEGEND);
  });
});

describe("the actions that run Cody", () => {
  // Each component that calls the agent from a button uses CodyButton.
  it.each([
    "ChatWidget.tsx",
    "TellCody.tsx",
    "ChoreSteps.tsx",
    "AskCodyForPerks.tsx",
    "PlanDraft.tsx",
  ])("%s uses CodyButton", (file) => {
    const source = readFileSync(new URL(`../src/components/${file}`, import.meta.url), "utf8");
    expect(source).toContain("<CodyButton");
  });
});
