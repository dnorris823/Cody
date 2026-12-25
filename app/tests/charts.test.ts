// The arithmetic of the charts, and what a chart says without its picture. Invented numbers.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CostDay } from "../shared/costs.ts";
import { type Column, Columns } from "../src/components/charts/Columns.tsx";
import {
  addingUp,
  axisTicks,
  axisUsd,
  daysToCome,
  limitFits,
  shortNumber,
  spansOf,
} from "../src/lib/charts.ts";

describe("the axis", () => {
  it("has round steps, and ends at or over the highest value", () => {
    expect(axisTicks(1.02)).toEqual([0, 0.5, 1, 1.5]);
    expect(axisTicks(0.3)).toEqual([0, 0.1, 0.2, 0.3]);
    expect(axisTicks(40)).toEqual([0, 20, 40]);
    for (const max of [0.0003, 0.007, 0.34, 1, 9.99, 26, 41, 1234, 768_877]) {
      const ticks = axisTicks(max);
      expect(ticks.at(-1), String(max)).toBeGreaterThanOrEqual(max);
      expect(ticks.length, String(max)).toBeGreaterThanOrEqual(3);
      expect(ticks.length, String(max)).toBeLessThanOrEqual(5);
    }
  });

  it("is only a zero when there is nothing", () => {
    expect(axisTicks(0)).toEqual([0]);
    expect(axisUsd([0])(0)).toBe("$0");
  });

  it("never cuts a token in half", () => {
    expect(axisTicks(2, true)).toEqual([0, 1, 2]);
  });

  it("writes dollars with as many cents as the steps need", () => {
    const says = (max: number) => axisTicks(max).map(axisUsd(axisTicks(max)));
    expect(says(1.02)).toEqual(["$0", "$0.50", "$1.00", "$1.50"]);
    expect(says(40)).toEqual(["$0", "$20", "$40"]);
    expect(says(0.012)).toEqual(["$0", "$0.005", "$0.010", "$0.015"]);
    for (const max of [0.0003, 0.007, 0.07, 0.7, 7]) {
      expect(new Set(says(max)).size, String(max)).toBe(says(max).length);
    }
  });

  it("writes big numbers short", () => {
    expect([0, 850, 1000, 12_400, 999_600, 1_250_000].map(shortNumber)).toEqual([
      "0",
      "850",
      "1K",
      "12K",
      "1M",
      "1.3M",
    ]);
  });
});

describe("the limit", () => {
  it("is on a chart only when the bars are still readable beside it", () => {
    expect([0, 0.3, 9.99, 10, 60].map((max) => limitFits(max, 40))).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
  });
});

describe("the bars", () => {
  const days = (from: string, count: number): CostDay[] =>
    Array.from({ length: count }, (_, n) => ({
      date: new Date(Date.parse(`${from}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10),
      costUsd: 1,
      runs: 2,
      inputTokens: 3,
      outputTokens: 4,
    }));

  it("are days up to a month, and weeks from Sunday over a longer time", () => {
    expect(spansOf(days("2026-12-01", 31))).toHaveLength(31);
    const weeks = spansOf(days("2026-07-01", 178));
    expect(weeks[0]).toMatchObject({ from: "2026-07-01", to: "2026-07-04", costUsd: 4 });
    expect(weeks[1]).toMatchObject({ from: "2026-07-05", to: "2026-07-11", costUsd: 7, runs: 14 });
    expect(weeks.at(-1)?.to).toBe("2026-12-25");
    expect(weeks.reduce((sum, w) => sum + w.inputTokens, 0)).toBe(178 * 3);
  });

  it("add up", () => {
    expect(addingUp([1, 0, 2])).toEqual([1, 1, 3]);
    expect(addingUp([])).toEqual([]);
  });

  it("leave room for the days still to come", () => {
    expect(daysToCome("2026-12-01", "2026-12-31", "2026-12-29")).toEqual([
      "2026-12-30",
      "2026-12-31",
    ]);
    expect(daysToCome("2026-11-01", "2026-11-30", "2026-12-25")).toEqual([]);
  });
});

describe("a chart without its picture", () => {
  const columns: Column[] = [
    { key: "a", value: 0, name: "Tue, Dec 1", says: "No runs" },
    { key: "b", value: 2, name: "Wed, Dec 2", says: "$2.00, 5 runs" },
    { key: "c", value: 0, name: "Thu, Dec 3", says: "", ahead: true },
  ];
  const draw = (picked: string | null) =>
    renderToStaticMarkup(
      createElement(Columns, {
        label: "What Cody cost each day",
        columns,
        ticks: [0, 1, 2],
        format: String,
        picked,
        onPick: () => {},
        summary: "Highest: Wed, Dec 2, $2.00.",
        head: ["Day", "Cost"],
      }),
    );

  it("has every number in a table and in the name of its button", () => {
    const html = draw(null);
    expect(html).toContain("<caption>What Cody cost each day</caption>");
    expect(html).toContain("<td>$2.00, 5 runs</td>");
    expect(html).toContain('aria-label="Wed, Dec 2: $2.00, 5 runs"');
    expect(html).toContain("Highest: Wed, Dec 2, $2.00.");
    // A day still to come is not a zero.
    expect(html).not.toContain("Thu, Dec 3");
  });

  it("is one stop for the Tab key", () => {
    for (const picked of [null, "a", "gone"]) {
      expect(draw(picked).match(/tabindex="0"/g), String(picked)).toHaveLength(1);
    }
    expect(draw("a")).toMatch(/tabindex="0"[^>]*aria-label="Tue, Dec 1/);
  });

  it("says the picked column's numbers in words", () => {
    expect(draw("b")).toContain("Wed, Dec 2: <strong>$2.00, 5 runs</strong>");
  });
});
