// What every theme gets from src/themes/parts.ts: the app's own layout unless
// the theme brings one, and the app's own again when a theme can't load.

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { movedAddress, pages } from "../src/pages/registry.tsx";
import { announceChoreDone, onChoreDone } from "../src/themes/justDone.tsx";
import { optionKey, readThemeOption, writeThemeOption } from "../src/themes/options.ts";
import { loadParts, NO_PARTS, type ThemeParts } from "../src/themes/parts.ts";
import { builtThemes } from "../src/themes/registry.ts";

const look = vi.hoisted(() => ({ parts: null as unknown, touches: {}, mode: "light" }));
const alex = { id: 1, name: "Alex", tailscaleLogin: null, color: "teal", showsPoints: true };

vi.mock("../src/themes/LookProvider.tsx", () => ({
  useLook: () => look,
  LookProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../src/lib/session.tsx", () => ({
  useSession: () => ({ me: alex, users: [alex], userById: () => alex }),
  useShowsPoints: () => alex.showsPoints,
  SessionProvider: ({ children }: { children: ReactNode }) => children,
}));

const { Screen } = await import("../src/App.tsx");

function draw(parts: ThemeParts | null, path = "/areas"): string {
  look.parts = parts;
  return renderToStaticMarkup(
    createElement(StaticRouter, { location: path }, createElement(Screen)),
  );
}

const OwnShell = ({ children }: { children: ReactNode }) =>
  createElement("div", { className: "own-shell" }, children);
const OwnPage = () => createElement("p", null, "The theme's own page");

/** The Areas page before anything has loaded. */
const AREAS = 'class="page today areas"';

describe("the frame around a page", () => {
  it("is the app's own for a theme with no parts", () => {
    const html = draw(NO_PARTS);
    expect(html).toContain('class="shell"');
    expect(html).toContain('class="bottombar"');
    // The pages in the bar, the Add and Menu buttons, and the page itself.
    for (const p of pages.filter((p) => p.nav === "bar")) {
      expect(html).toContain(`href="${p.path}"`);
    }
    expect(html).toContain("<span>Add</span>");
    expect(html).toContain("<span>Menu</span>");
    expect(html).toContain(AREAS);
  });

  it("is the theme's own when it brings one, around the same page", () => {
    const html = draw({ Shell: OwnShell });
    expect(html).toContain('class="own-shell"');
    expect(html).not.toContain('class="bottombar"');
    expect(html).toContain(AREAS);
  });

  it("is empty while a theme loads, so no other layout flashes past", () => {
    expect(draw(null)).toBe("");
  });
});

describe("a page a theme draws itself", () => {
  it("takes the place of the app's page at that path only", () => {
    const parts = { pages: { "/areas": OwnPage } };
    expect(draw(parts)).toContain("The theme&#x27;s own page");
    expect(draw(parts, "/nowhere")).toContain("That page doesn&#x27;t exist.");
    expect(draw({ pages: { "/me": OwnPage } })).toContain(AREAS);
    // A page that only the theme has.
    expect(draw({ pages: { "/crew": OwnPage } }, "/crew")).toContain("The theme&#x27;s own page");
  });
});

describe("an address from before", () => {
  it.each([
    ["/today", "", "", "/"],
    ["/family", "", "", "/"],
    ["/more", "", "", "/#menu"],
    ["/theme", "", "", "/themes"],
    ["/settings", "", "#theme", "/themes"],
    ["/house", "", "", "/areas"],
    ["/house", "", "#plans", "/plans"],
    ["/chores", "", "", "/list"],
    ["/chores", "?tab=areas", "", "/areas"],
    ["/chores", "?tab=plans", "", "/plans"],
    ["/chores", "?join=4", "", "/list?join=4"],
    ["/chores", "", "#chore-12", "/list#chore-12"],
  ])("goes on from %s%s%s", (path, search, hash, to) => {
    expect(movedAddress(path, search, hash)).toBe(to);
  });

  it("leaves the pages that stayed, and the ones that never were", () => {
    for (const path of [...pages.map((p) => p.path), "/nowhere"]) {
      expect(movedAddress(path, "", ""), path).toBeNull();
    }
  });
});

describe("loading a theme's parts", () => {
  it("gives what the theme brings", async () => {
    const parts = { Shell: OwnShell };
    expect(await loadParts(async () => parts)).toBe(parts);
  });

  it("falls back to the app's own layout when they can't load", async () => {
    const lost = () => Promise.reject(new Error("Failed to fetch"));
    const parts = await loadParts(lost);
    expect(parts).toBe(NO_PARTS);
    expect(draw(parts)).toContain('class="shell"');
  });

  it("falls back when a theme's code throws at once", async () => {
    const broken = () => {
      throw new Error("no");
    };
    expect(await loadParts(broken)).toBe(NO_PARTS);
  });
});

describe("the themes in the registry", () => {
  it("only draw pages that exist, and name each switch once", async () => {
    const paths = pages.map((p) => p.path);
    for (const theme of builtThemes()) {
      const parts = (await theme.parts?.()) ?? NO_PARTS;
      for (const path of Object.keys(parts.pages ?? {})) {
        // An address that moved in the app may still be a page in a theme.
        expect(paths.includes(path) || movedAddress(path, "", "") !== null, path).toBe(true);
      }
      const keys = (theme.options ?? []).map((o) => o.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe("onChoreDone", () => {
  beforeEach(() => vi.stubGlobal("window", new EventTarget()));
  afterEach(() => vi.unstubAllGlobals());

  it("hears each chore done, and stops when asked", () => {
    const heard: number[] = [];
    const stop = onChoreDone((id) => heard.push(id));
    announceChoreDone(3);
    announceChoreDone(8);
    stop();
    announceChoreDone(9);
    expect(heard).toEqual([3, 8]);
  });
});

describe("a theme's own switch", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("starts off, and each theme keeps its own", () => {
    expect(readThemeOption("jet-age-v2", "sound")).toBe(false);
    writeThemeOption("jet-age-v2", "sound", true);
    expect(readThemeOption("jet-age-v2", "sound")).toBe(true);
    expect(readThemeOption("black-mesa-v2", "sound")).toBe(false);
    writeThemeOption("jet-age-v2", "sound", false);
    expect(store.has(optionKey("jet-age-v2", "sound"))).toBe(false);
  });

  it("stays off when storage is blocked", () => {
    vi.stubGlobal("localStorage", undefined);
    writeThemeOption("jet-age-v2", "sound", true);
    expect(readThemeOption("jet-age-v2", "sound")).toBe(false);
  });
});
