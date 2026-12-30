// Each person's app icon, at the addresses a phone asks.

import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appIconOf } from "../server/app.ts";
import { appIcons } from "../server/icons.ts";
import { APP_ICONS, DEFAULT_ICON, iconFor } from "../shared/appIcons.ts";
import type { ResolvedSetting } from "../shared/settings.ts";
import { makeApp, testConfig } from "./helpers.ts";

const FILES = [
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
];
const ask = (icon: string, path: string) => appIcons("./public", () => icon).request(path);

describe("the files", () => {
  it.each(APP_ICONS.map((i) => i.value))("has all of %s", (icon) => {
    for (const file of FILES) expect(existsSync(`public/icons/${icon}/${file}`)).toBe(true);
  });

  it("has no two icons that are the same picture", () => {
    const pictures = APP_ICONS.map((i) =>
      readFileSync(`public/icons/${i.value}/icon-512.png`, "base64"),
    );
    expect(new Set(pictures).size).toBe(APP_ICONS.length);
  });
});

describe("what a phone gets", () => {
  it.each(FILES)("has %s as the person's own, asked for each time", async (file) => {
    const res = await ask("cabin", `/${file}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-cache");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(
      readFileSync(`public/icons/cabin/${file}`),
    );
  });

  it("has a manifest that names files that are there", async () => {
    const res = await ask("house", "/manifest.webmanifest");
    expect(res.headers.get("content-type")).toContain("application/manifest+json");
    const { icons } = await res.json();
    expect(icons.length).toBeGreaterThan(0);
    for (const { src } of icons) {
      expect(src).toContain("/icons/house/");
      expect(existsSync(`public${src}`)).toBe(true);
    }
  });
});

describe("the setting", () => {
  const put = (t: ReturnType<typeof makeApp>, value: unknown, scope = "mine") =>
    t.request(t.sam, "/api/settings/appIcon", "PUT", { scope, value });
  const now = (all: ResolvedSetting[]) => all.find((s) => s.key === "appIcon")?.effective;

  it("is for one person, and starts as the checklist", async () => {
    const t = makeApp();
    expect(now(await t.json(put(t, "cabin")))).toBe("cabin");
    expect(now(await t.json(t.request(t.alex, "/api/settings")))).toBe("list");
  });

  it("refuses an icon Cody doesn't have, and a family default", async () => {
    const t = makeApp();
    expect((await put(t, "../../secrets")).status).toBe(400);
    expect((await put(t, "cabin", "family")).status).toBe(400);
  });

  it("goes by the login of whoever asks", async () => {
    const t = makeApp();
    await put(t, "cabin");
    const login = (name: string) => (h: string) =>
      h === "tailscale-user-login" ? name : undefined;
    const icon = (name: string) => appIconOf(t.db, testConfig, login(name));
    expect(icon(t.sam.tailscaleLogin as string)).toBe("cabin");
    expect(icon(t.alex.tailscaleLogin as string)).toBe("list");
    expect(icon("stranger@example.com")).toBe("list");
  });

  it("falls back to the default for an icon that has gone", () => {
    expect(iconFor("bubble")).toBe(DEFAULT_ICON);
    expect(iconFor(undefined)).toBe(DEFAULT_ICON);
  });
});
