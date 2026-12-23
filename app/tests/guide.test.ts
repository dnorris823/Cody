import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildGuide, GUIDE_HTML, GUIDE_MD } from "../scripts/build-guide.ts";
import { inline, renderBody, slug } from "../scripts/guideHtml.ts";
import { codyTools } from "../server/agent/tools.ts";
import type { Calendar } from "../server/calendar.ts";
import { openDb } from "../server/db.ts";
import { guideForAgent } from "../server/guide.ts";
import { memoryNotifier } from "../server/push.ts";
import * as repo from "../server/repo.ts";

const markdown = readFileSync(GUIDE_MD, "utf8");
const noImage = () => ({ mime: "image/webp", base64: "" });

describe("the guide", () => {
  it("matches docs/guide.html. Run npm run guide after changing it", () => {
    const onDisk = readFileSync(GUIDE_HTML, "utf8").replace(/\r\n/g, "\n");
    expect(onDisk === buildGuide(), "docs/guide.html is out of date. Run npm run guide.").toBe(
      true,
    );
  });

  it("links only to headings it has", () => {
    const { headings } = renderBody(markdown, noImage);
    const ids = new Set(headings.map((h) => h.id));
    const anchors = [...markdown.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);
    expect(anchors.length).toBeGreaterThan(0);
    expect(anchors.filter((a) => !ids.has(a ?? ""))).toEqual([]);
  });

  it("names every screenshot that exists", () => {
    const images = [...markdown.matchAll(/^!\[[^\]]*\]\(([^)]+)\)$/gm)].map((m) => m[1]);
    expect(images.length).toBeGreaterThan(0);
    // buildGuide reads each one, so a missing file throws.
    expect(() => buildGuide()).not.toThrow();
  });

  it("uses no em dashes", () => {
    expect(markdown).not.toContain("—");
  });

  it("gives Cody the text without the screenshots", () => {
    const text = guideForAgent();
    expect(text).toContain("## Set up your iPhone");
    expect(text).not.toMatch(/!\[/);
    expect(text).not.toMatch(/\n{3,}/);
  });
});

describe("the guide's page builder", () => {
  it("says which line it can't read, and never hangs on it", () => {
    const load = () => ({ mime: "", base64: "" });
    expect(() => renderBody("# Guide\n\n## One\n\n#### Too deep\n", load)).toThrow("#### Too deep");
  });

  it("makes anchors the way GitHub does", () => {
    expect(slug("Cody's questions")).toBe("codys-questions");
    expect(slug("Model, thinking and style")).toBe("model-thinking-and-style");
    expect(slug("1. Accept the Tailscale invite")).toBe("1-accept-the-tailscale-invite");
  });

  it("escapes text and keeps code as written", () => {
    expect(inline("**Bold** <b> and `a**b**<c>`")).toBe(
      "<strong>Bold</strong> &lt;b&gt; and <code>a**b**&lt;c&gt;</code>",
    );
    expect(inline("[Undo](#history-and-undo)")).toBe('<a href="#history-and-undo">Undo</a>');
  });

  it("reads lists with lines folded under an item", () => {
    const { body } = renderBody("# T\n\n## S\n\n- One\n  more\n- Two\n\n1. First\n", noImage);
    expect(body).toContain("<li>One more</li>\n<li>Two</li>");
    expect(body).toContain("<ol>\n<li>First</li>\n</ol>");
  });
});

describe("read_guide", () => {
  it("returns the guide to Cody's chat", async () => {
    const db = openDb(":memory:");
    const user = repo.createUser(db, { userId: null, via: "system" }, { name: "Alex" });
    const tools = codyTools({
      db,
      timezone: "America/Los_Angeles",
      notifier: memoryNotifier(),
      calendar: {} as Calendar,
      user,
    });
    const tool = tools.find((t) => t.name === "read_guide");
    expect(tool).toBeDefined();
    // biome-ignore lint/suspicious/noExplicitAny: the tool takes no input
    const result = await tool?.handler({} as any, undefined);
    expect(result?.content[0]).toMatchObject({ type: "text", text: guideForAgent() });
  });
});
