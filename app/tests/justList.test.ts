// The first page of a theme that is only boxes to tick. Invented data.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Chore, Tonight } from "../shared/types.ts";

vi.mock("../src/themes/LookProvider.tsx", () => ({
  useLook: () => ({ theme: "just-a-list", mode: "dark", touches: { DoneMark: () => null } }),
}));
const { JustList } = await import("../src/today/JustList.tsx");
const { TodayProvider } = await import("../src/today/TodayContext.tsx");
const { THEME_REGISTRY } = await import("../src/themes/registry.ts");

const chore = (id: number, title: string) =>
  ({ id, title, estimateMinutes: 10, typedEstimateMinutes: 10, points: 4 }) as unknown as Chore;
const evening = (over: Partial<Tonight> = {}) =>
  ({
    date: "2026-12-30",
    minutes: 30,
    chores: [chore(1, "Sweep the hall"), chore(2, "Fold towels"), chore(3, "Post a letter")],
    list: [
      { choreId: 1, done: null, why: { kind: "due" } },
      { choreId: 2, done: { at: "2026-12-30T20:00:00Z" }, why: { kind: "due" } },
    ],
    anyone: [],
    rest: [],
    ...over,
  }) as unknown as Tonight;

const page = (tonight: Tonight) =>
  renderToStaticMarkup(
    createElement(TodayProvider, {
      value: { evening: tonight, nameOf: () => "Sam", busy: false, asks: [] } as never,
      // biome-ignore lint/correctness/noChildrenProp: the provider's type asks for it here
      children: createElement(JustList, null, "The dinner and the week"),
    }),
  );

describe("just a list", () => {
  it("is a box and a name for each chore, and says nothing else about it", () => {
    const html = page(evening());
    expect(html.match(/class="check"/g)).toHaveLength(2);
    expect(html).toContain('aria-pressed="true"');
    expect(html).not.toMatch(/10 min|pts|slim-note/);
  });

  it("keeps the rest of the page one tap away", () => {
    const html = page(evening({ rest: [{ choreId: 3, why: { kind: "due" } }] as never }));
    expect(html).toContain("Later");
    expect(html).toContain("Everything else");
    expect(html).not.toContain("Post a letter");
    expect(html).not.toContain("The dinner and the week");
  });

  it("shows what anyone can do with a box too", () => {
    const html = page(evening({ anyone: [{ choreId: 3 }] as never }));
    expect(html).toContain("Anyone");
    expect(html).toContain("Post a letter");
    expect(html).not.toContain("take it");
  });

  it("says so when there is nothing", () => {
    expect(page(evening({ list: [] }))).toContain("Nothing tonight.");
  });

  it("is what the theme asks for, and no other theme does", () => {
    const bare = Object.entries(THEME_REGISTRY).filter(([, t]) => t.bare);
    expect(bare.map(([id]) => id)).toEqual(["just-a-list"]);
  });
});
