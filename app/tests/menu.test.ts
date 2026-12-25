// The menu: every page in it once, and the page you are on lit, on a phone and a computer.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { matchPath, StaticRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MENU_GROUPS, pages } from "../src/pages/registry.tsx";

const alex = { id: 1, name: "Alex", tailscaleLogin: null, color: "teal", showsPoints: true };
const mine = vi.hoisted(() => ({ points: false }));
vi.mock("../src/lib/session.tsx", () => ({
  useSession: () => ({ me: alex, users: [alex], userById: () => alex }),
  useShowsPoints: () => mine.points,
}));

const { MenuButton, SideMenu } = await import("../src/components/Menu.tsx");

const draw = (what: typeof SideMenu | typeof MenuButton, path: string): string =>
  renderToStaticMarkup(createElement(StaticRouter, { location: path }, createElement(what)));
const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
const lit = (html: string) =>
  [...html.matchAll(/<a [^>]*>/g)]
    .filter(([tag]) => /class="[^"]*active/.test(tag))
    .flatMap(([tag]) => links(tag));

beforeEach(() => {
  mine.points = false;
});

describe("the menu", () => {
  it("has every page once, in the order of the groups", () => {
    mine.points = true;
    const listed = pages.filter((p) => p.nav !== "hidden").map((p) => p.path);
    const found = links(draw(SideMenu, "/"));
    expect([...found].sort()).toEqual([...listed].sort());
    expect(found.slice(0, 2)).toEqual(["/", "/list"]);
  });

  it("has a group for every kind of page, so a new page can't be lost", () => {
    const navs = MENU_GROUPS.flatMap((g) => g.navs);
    for (const p of pages) {
      expect(p.nav === "hidden" || navs.includes(p.nav), p.path).toBe(true);
    }
  });

  it("leaves out a page the person has turned off", () => {
    expect(links(draw(SideMenu, "/"))).not.toContain("/perks");
  });

  it.each([
    ["/", "/"],
    ["/settings", "/settings"],
    ["/plans", "/plans"],
    ["/plans/3", "/plans"],
    ["/chores/areas/2", "/areas"],
    ["/chores/7", "/list"],
  ])("on %s lights %s and nothing else", (path, page) => {
    expect(lit(draw(SideMenu, path))).toEqual([page]);
  });

  it("knows where every details page belongs", () => {
    for (const p of pages.filter((p) => p.nav === "hidden")) {
      expect(
        pages.some((up) => up.nav !== "hidden" && matchPath(up.path, p.parent ?? "")),
        p.path,
      ).toBe(true);
    }
  });
});

describe("the Menu button in the bar", () => {
  it("is lit only on a page the bar doesn't have", () => {
    expect(draw(MenuButton, "/")).not.toContain('class="active"');
    expect(draw(MenuButton, "/chores/7")).not.toContain('class="active"');
    expect(draw(MenuButton, "/calendar")).toContain('class="active"');
    expect(draw(MenuButton, "/plans/3")).toContain('class="active"');
  });
});
