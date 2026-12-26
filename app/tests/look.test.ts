// The first paint, the status bar, and what a retired theme shows.
// Invented people. No real family data in this repository.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chatStyleFor, styleInstruction, THEME_VOICES } from "../server/agent/chatStyle.ts";
import type { ResolvedSetting } from "../shared/settings.ts";
import { DEFAULT_THEME, THEMES } from "../shared/themes.ts";
import { applyLook, LOOK_KEY, readCachedLook, setStatusBar, toLook } from "../src/themes/look.ts";
import { THEME_REGISTRY, themeFor } from "../src/themes/registry.ts";
import { makeApp } from "./helpers.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RETIRED = [
  "warm-paper",
  "nordic",
  "garden",
  "ink",
  "sunny",
  "pastel",
  "black-mesa",
  "black-mesa-v2",
  "jet-age",
  "jet-age-v2",
];

/** The parts of the page that a look touches: <html>, and the two theme-color tags. */
class Page {
  html = new Map<string, string>();
  tags = { light: "", dark: "" };
  store = new Map<string, string>();
  dark = false;

  document = {
    documentElement: {
      setAttribute: (name: string, value: string) => this.html.set(name, value),
      dataset: new Proxy({} as Record<string, string>, {
        set: (_, name, value) => {
          this.html.set(`data-${String(name)}`, value);
          return true;
        },
      }),
    },
    querySelector: (query: string) => {
      const mode = query.includes("scheme: dark") ? "dark" : "light";
      return {
        setAttribute: (_: string, value: string) => {
          this.tags[mode] = value;
        },
      };
    },
  };
  localStorage = {
    getItem: (key: string) => this.store.get(key) ?? null,
    setItem: (key: string, value: string) => this.store.set(key, value),
  };
  matchMedia = () => ({ matches: this.dark });
}

let page: Page;
beforeEach(() => {
  page = new Page();
  vi.stubGlobal("window", { matchMedia: page.matchMedia });
  vi.stubGlobal("document", page.document);
  vi.stubGlobal("localStorage", page.localStorage);
});
afterEach(() => {
  setStatusBar(null);
  vi.unstubAllGlobals();
});

/** Runs the script in index.html, which paints the last look before the app loads. */
function firstPaint(cached?: unknown): void {
  if (cached) page.store.set(LOOK_KEY, JSON.stringify(cached));
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
  new Function("localStorage", "matchMedia", "document", script)(
    page.localStorage,
    page.matchMedia,
    page.document,
  );
}

describe("the first paint", () => {
  it("shows the default on a first visit", () => {
    firstPaint();
    expect(page.html.get("data-theme")).toBe(DEFAULT_THEME);
    expect(page.html.get("data-mode")).toBe("light");
  });

  it.each(THEMES.map((t) => t.value))("shows %s from the last visit, with its status bar", (id) => {
    const themeColor = { light: "#111111", dark: "#222222" };
    firstPaint({ theme: id, appearance: "dark", themeColor });
    expect(page.html.get("data-theme")).toBe(id);
    expect(page.html.get("data-mode")).toBe("dark");
    expect(page.tags).toEqual({ light: "#222222", dark: "#222222" });
  });

  it.each(RETIRED)("shows the default for %s, and leaves its status bar out", (id) => {
    firstPaint({
      theme: id,
      appearance: "auto",
      themeColor: { light: "#111111", dark: "#222222" },
    });
    expect(page.html.get("data-theme")).toBe(DEFAULT_THEME);
    expect(page.tags).toEqual({ light: "", dark: "" });
  });
});

describe("a retired theme", () => {
  it.each(RETIRED)("%s is not offered, and shows the default", (id) => {
    expect(THEMES.map((t) => String(t.value))).not.toContain(id);
    expect(themeFor(id).id).toBe(DEFAULT_THEME);
    expect(toLook(id, "dark")).toEqual({ theme: DEFAULT_THEME, appearance: "dark" });
    page.store.set(LOOK_KEY, JSON.stringify({ theme: id, appearance: "light" }));
    expect(readCachedLook()).toEqual({ theme: DEFAULT_THEME, appearance: "light" });
  });

  it.each([
    ["warm-paper", "ink"],
    ["black-mesa", "jet-age-v2"],
    ["jet-age", "black-mesa-v2"],
  ])("%s for the family and %s for a person stay saved, and nothing fails", async (all, own) => {
    const { db, alex, sam, request, json } = makeApp();
    const save = db.prepare("INSERT INTO settings (scope, key, value) VALUES (?, 'theme', ?)");
    save.run("family", JSON.stringify(all));
    save.run(`user:${sam.id}`, JSON.stringify(own));

    for (const [who, id] of [
      [alex, all],
      [sam, own],
    ] as const) {
      const res = await request(who, "/api/settings");
      expect(res.status).toBe(200);
      const settings = await json<ResolvedSetting[]>(res);
      const theme = settings.find((s) => s.key === "theme");
      expect(theme?.effective).toBe(id);
      expect(toLook(theme?.effective, "auto").theme).toBe(DEFAULT_THEME);
      expect(chatStyleFor(db, who.id).theme).toBe(DEFAULT_THEME);
      expect(styleInstruction("theme", chatStyleFor(db, who.id).theme)).toContain(
        THEME_VOICES[DEFAULT_THEME],
      );
    }

    // Another setting saves as before, and an older Cody still finds its theme.
    const res = await request(sam, "/api/settings/appearance", "PUT", {
      scope: "mine",
      value: "dark",
    });
    expect(res.status).toBe(200);
    const rows = db.prepare("SELECT value FROM settings WHERE key = 'theme' ORDER BY scope").all();
    expect(rows.map((r) => r.value)).toEqual([all, own].map((id) => JSON.stringify(id)));
  });

  it.each(RETIRED)("%s can't be chosen again", async (value) => {
    const { sam, request } = makeApp();
    const res = await request(sam, "/api/settings/theme", "PUT", { scope: "mine", value });
    expect(res.status).toBe(400);
  });
});

describe("the status bar", () => {
  const own = THEME_REGISTRY.rainier.themeColor;

  it("follows the theme in each of the phone's modes", () => {
    applyLook({ theme: "rainier", appearance: "auto" });
    expect(page.tags).toEqual(own);
    applyLook({ theme: "rainier", appearance: "dark" });
    expect(page.tags).toEqual({ light: own.dark, dark: own.dark });
  });

  it("keeps the sky's color through a change of look, and gives it back", () => {
    applyLook({ theme: "rainier", appearance: "light" });
    setStatusBar("#c98d5f");
    expect(page.tags).toEqual({ light: "#c98d5f", dark: "#c98d5f" });
    applyLook({ theme: "rainier", appearance: "dark" });
    expect(page.tags).toEqual({ light: "#c98d5f", dark: "#c98d5f" });
    setStatusBar(null);
    expect(page.tags).toEqual({ light: own.dark, dark: own.dark });
  });
});
