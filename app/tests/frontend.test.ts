// The built files as the server hands them out.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { frontend } from "../server/frontend.ts";

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "cody-frontend-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<title>Cody</title>");
  writeFileSync(join(dir, "manifest.webmanifest"), "{}");
  writeFileSync(join(dir, "assets", "r-mountain-BEv2oklX.webp"), "picture");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const get = (path: string) => frontend(dir.replaceAll("\\", "/")).request(path);

describe("the built frontend", () => {
  it("lets a phone keep a file that is named after its contents", async () => {
    const res = await get("/assets/r-mountain-BEv2oklX.webp");
    expect(await res.text()).toBe("picture");
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it.each(["/", "/index.html", "/manifest.webmanifest", "/chores"])(
    "has %s asked for again each time",
    async (path) => {
      const res = await get(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBeNull();
    },
  );

  it("never has the page kept under the name of an old picture", async () => {
    const res = await get("/assets/r-mountain-old.webp");
    expect(await res.text()).toContain("Cody");
    expect(res.headers.get("cache-control")).toBeNull();
  });
});
