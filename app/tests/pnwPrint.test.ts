// Printing the layers of a scene, with pictures that don't always load.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mix } from "../src/themes/pnw/light.ts";
import { print } from "../src/themes/pnw/print.ts";

const DAY: Mix = { dawn: 0, day: 1, dusk: 0, night: 0 };
const DUSK: Mix = { dawn: 0, day: 0, dusk: 1, night: 0 };

/** Pictures by the start of their name: how often each still has to fail, and what holds it up. */
let failures: Record<string, number>;
let held: Promise<void> | null;
let asked: string[];

class FakeImage {
  src = "";
  naturalWidth = 4;
  naturalHeight = 2;
  async decode() {
    const name = /([a-z0-9]+(?:-[a-z0-9]+)?)\.webp/.exec(this.src)?.[1] ?? this.src;
    asked.push(name);
    if (held && name === "r-foot") await held;
    if ((failures[name] ?? 0) > 0) {
      failures[name] = (failures[name] ?? 0) - 1;
      throw new Error("not reachable");
    }
  }
}

function canvas(art: string) {
  const drawn: number[] = [];
  return {
    dataset: { art } as Record<string, string>,
    width: 0,
    height: 0,
    drawn,
    getContext: () => ({
      clearRect() {},
      drawImage() {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4).fill(200),
      }),
      putImageData: ({ data }: { data: Uint8ClampedArray }) => drawn.push(data[0] ?? 0),
    }),
  };
}
const page = (...layers: ReturnType<typeof canvas>[]) =>
  ({ querySelectorAll: () => layers }) as unknown as ParentNode;

beforeEach(() => {
  failures = {};
  held = null;
  asked = [];
  vi.stubGlobal("Image", FakeImage);
});
afterEach(() => vi.unstubAllGlobals());

describe("printing a scene", () => {
  it("says no when a picture didn't load, and fetches only that one again", async () => {
    failures = { "r-firs": 1 };
    const firs = canvas("r-firs");
    const mountain = canvas("r-mountain");
    expect(await print(page(firs, mountain), "rainier", "light", DAY)).toBe(false);
    expect([firs.drawn.length, mountain.drawn.length]).toEqual([0, 1]);

    asked = [];
    expect(await print(page(firs, mountain), "rainier", "light", DAY)).toBe(true);
    expect([firs.drawn.length, mountain.drawn.length]).toEqual([1, 1]);
    expect(asked).toEqual(["r-firs"]);
  });

  it("waits for a picture that an earlier call started", async () => {
    let arrive = () => {};
    held = new Promise((resolve) => {
      arrive = resolve;
    });
    const foot = canvas("r-foot");
    const first = print(page(foot), "rainier", "light", DAY);
    const second = print(page(foot), "rainier", "light", DAY);
    const early = await Promise.race([second, new Promise((r) => setTimeout(r, 20, "waiting"))]);
    expect(early).toBe("waiting");
    arrive();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(foot.drawn).toHaveLength(1);
  });

  it("prints again when the light changes", async () => {
    const cloud = canvas("r-cloud1");
    await print(page(cloud), "rainier", "light", DAY);
    await print(page(cloud), "rainier", "light", DUSK);
    expect(cloud.drawn).toHaveLength(2);
    expect(cloud.drawn[0]).not.toBe(cloud.drawn[1]);
  });
});
