import nightPicture from "./assets/flat-dark.webp?url";
import dayPicture from "./assets/flat-light.webp?url";
import type { Scene, SceneOptions, SceneState } from "./engine.ts";
import type { View } from "./rooms.ts";

// For a phone with no WebGL2: one picture of the lit mountain for each mode. The
// camera moves over it instead of through it, and the names still sit on their
// rooms. Lights and water stay as they are.

/** The part of the mountain in the picture, and how many of its pixels a metre takes. */
export const FLAT = { left: -26, right: 54, top: 20, bottom: -34, ppu: 16 } as const;

const nothing = async () => {};

/** The parts of a scene the director uses. */
export type Stage = Pick<
  Scene,
  | "S"
  | "resize"
  | "wake"
  | "stir"
  | "show"
  | "look"
  | "toPx"
  | "setLamp"
  | "strike"
  | "setBays"
  | "tramTo"
  | "setHour"
  | "setSoft"
  | "still"
  | "cascade"
  | "destroy"
>;

export function createFlat(host: HTMLElement, opts: SceneOptions): Stage {
  const img = document.createElement("img");
  img.alt = "";
  img.className = "bm-flat";
  img.src = opts.dark ? nightPicture : dayPicture;
  host.append(img);
  const S = {
    w: 1,
    h: 1,
    px: opts.px,
    view: { x: 1, z: -10, ppu: 8.5, d: 62, ex: 1, ez: 2.2 } as View,
    edge: [0, 1e5, 1e5],
    lamps: {},
    tram: null,
  } as unknown as SceneState;
  const toPx = (x: number, z: number): [number, number] => [
    (x - S.view.x) * S.view.ppu + S.w / 2,
    S.h / 2 - (z - S.view.z) * S.view.ppu,
  ];
  function place() {
    const [x, y] = toPx(FLAT.left, FLAT.top);
    img.style.transform = `translate(${x}px, ${y}px) scale(${S.view.ppu / FLAT.ppu})`;
    opts.onDraw();
  }
  return {
    S,
    toPx,
    resize(w, h) {
      S.w = w;
      S.h = h;
      place();
    },
    wake: place,
    async look(view) {
      S.view = view;
      place();
    },
    async setHour(dark) {
      img.src = dark ? nightPicture : dayPicture;
    },
    still: () => null,
    stir: () => {},
    show: () => {},
    setLamp: () => {},
    setBays: () => {},
    setSoft: () => {},
    strike: nothing,
    tramTo: nothing,
    cascade: nothing,
    destroy: () => img.remove(),
  };
}
