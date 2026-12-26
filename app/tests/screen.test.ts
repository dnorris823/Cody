// The frame around every page, the addresses from before, and the word that a chore is done.

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { movedAddress, pages } from "../src/pages/registry.tsx";
import { announceChoreDone, onChoreDone } from "../src/themes/justDone.tsx";

const look = vi.hoisted(() => ({ theme: "rainier", mode: "light", touches: {} as unknown }));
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
look.touches = (await import("../src/themes/registry.ts")).THEME_REGISTRY.rainier.touches;

const draw = (path: string): string =>
  renderToStaticMarkup(createElement(StaticRouter, { location: path }, createElement(Screen)));

describe("the frame around a page", () => {
  it("has the bar with its pages, Add and Menu, and the page itself", () => {
    const html = draw("/areas");
    expect(html).toContain('class="shell"');
    expect(html).toContain('class="bottombar"');
    for (const p of pages.filter((p) => p.nav === "bar")) {
      expect(html).toContain(`href="${p.path}"`);
    }
    expect(html).toContain("<span>Add</span>");
    expect(html).toContain("<span>Menu</span>");
    // The Areas page before anything has loaded.
    expect(html).toContain('class="page today areas"');
  });

  it("says so when there is no such page", () => {
    expect(draw("/nowhere")).toContain("That page doesn&#x27;t exist.");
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
