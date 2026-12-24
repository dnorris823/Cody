// The three themes. Every color is here, so measure/contrast.mjs can check them.
//
// The page is in two halves. `page` is tonight, `next` is what is coming, and `band`
// is the line of seven days between them. `sky` has three colors for each phase of the
// day: the top, the horizon, and the sun or moon. The pictures' own inks are in print.js.

import { blendAll, PHASES, PLUM, plumAt } from "../../themes/pnw/src/light.ts";

export const THEMES = {
  rainier: {
    name: "Rainier",
    about: "The mountain, and the forest under it",
    font: '"Signika Variable", "Trebuchet MS", sans-serif',
    base: 16,
    light: {
      page: "#e9dcc2", raised: "#f4ead5", sunk: "#dccdae", ink: "#28302a", soft: "#4b4936", hair: "#cbb994",
      accent: "#2c5140", onAccent: "#f7eedb", pick: "#cfd3b2",
      sign: "#5b3c22", onSign: "#f8ead0", mark: "#b44e24", onMark: "#fff3e2", cody: "#8c3a15",
      band: "#2b4537", onBand: "#f6ecd6", bandSoft: "#bfcbb0", bandLit: "#3f5c4b",
      next: "#cfd2b1", onNext: "#22302a", nextSoft: "#38432f", nextHair: "#b0b78f", nextLit: "#dcdec2",
      bar: "#22372c", onBar: "#f8efdc", barSoft: "#b4c0a5", warn: "#8a2f0e", ring: "#f7eedb",
    },
    dark: {
      page: "#1f2a25", raised: "#2a3730", sunk: "#18211d", ink: "#efe3c9", soft: "#b4b59c", hair: "#3b4a42",
      accent: "#b9cc9f", onAccent: "#1a261f", pick: "#38493f",
      sign: "#b78a56", onSign: "#22150a", mark: "#cf6635", onMark: "#1f0d05", cody: "#f0a070",
      band: "#101914", onBand: "#f3e7cc", bandSoft: "#a5b098", bandLit: "#22332a",
      next: "#26352d", onNext: "#ece1c6", nextSoft: "#aab196", nextHair: "#3b4c42", nextLit: "#304139",
      bar: "#0d1511", onBar: "#f8efdc", barSoft: "#9dab93", warn: "#f5a988", ring: "#efe3c9",
    },
    sun: "#bd5527",
    sky: { dawn: ["#e2b9a0", "#f0d5b8", "#cf6238"], day: ["#d8bb92", "#e8d4b0", "#bd5527"], dusk: ["#c98d5f", "#e6b27c", "#a63c1b"], night: ["#22343a", "#33494c", "#eedfb8"] },
  },
  "orcas-island": {
    name: "Orcas Island",
    about: "The golden Sound, above the water and below it",
    font: '"Piazzolla Variable", Georgia, serif',
    base: 15.4,
    light: {
      page: "#e4eae6", raised: "#f6edcf", sunk: "#d3ddda", ink: "#1b2f3b", soft: "#3f525c", hair: "#bccbca",
      accent: "#23506c", onAccent: "#f7f0d8", pick: "#c9dade",
      sign: "#e0b04a", onSign: "#1d2a30", mark: "#d9a43a", onMark: "#1d2a30", cody: "#6f5000",
      band: "#2b5468", onBand: "#f7f0d8", bandSoft: "#c3d5da", bandLit: "#6f95a4",
      next: "#1d3f51", onNext: "#f1ead2", nextSoft: "#b3c8cc", nextHair: "#35596a", nextLit: "#2a5063",
      bar: "#122a37", onBar: "#fdf3d2", barSoft: "#a3b9bf", warn: "#8b1a5c", ring: "#fbf6e5",
    },
    dark: {
      page: "#1b3342", raised: "#25414f", sunk: "#152936", ink: "#eee7cd", soft: "#a9bdc3", hair: "#36525f",
      accent: "#a5d0dc", onAccent: "#10242f", pick: "#2f5062",
      sign: "#e0b04a", onSign: "#1f1805", mark: "#dba93f", onMark: "#1f1805", cody: "#efcb74",
      band: "#142836", onBand: "#f3ebd0", bandSoft: "#a3b8bf", bandLit: "#34566a",
      next: "#11232f", onNext: "#e9e3ca", nextSoft: "#9fb3ba", nextHair: "#27414f", nextLit: "#1b3341",
      bar: "#091620", onBar: "#fdf3d2", barSoft: "#93a8b0", warn: "#f3a3cb", ring: "#eee7cd",
    },
    sun: "#d9a43a",
    sky: { dawn: ["#e4bfae", "#f5dfc4", "#fbe4c4"], day: ["#e8cc80", "#f5e5b3", "#fcf2cf"], dusk: ["#d6894a", "#f1bb6a", "#f8d88f"], night: ["#1a2e42", "#2a4459", "#eee7c8"] },
  },
  "bainbridge": {
    name: "Bainbridge",
    about: "The evening ferry, with the Olympics behind it",
    font: '"Barlow Semi Condensed", "Arial Narrow", sans-serif',
    base: 17,
    light: {
      page: "#f1ebdf", raised: "#fbf7ee", sunk: "#e2dccf", ink: "#10292d", soft: "#445150", hair: "#cfcabb",
      accent: "#0f4c52", onAccent: "#fbf3e4", pick: "#cfdfda",
      sign: "#b8481c", onSign: "#fff5e8", mark: "#0f4c52", onMark: "#fbf3e4", cody: "#95370f",
      band: "#0f4147", onBand: "#fbf1df", bandSoft: "#afcbc8", bandLit: "#1f5a60",
      next: "#d5dfda", onNext: "#0d262b", nextSoft: "#2f4546", nextHair: "#a9bdb8", nextLit: "#e4ebe6",
      bar: "#0b3136", onBar: "#fff3e0", barSoft: "#a7c1be", warn: "#99280a", ring: "#fbf7ee",
    },
    dark: {
      page: "#0f3439", raised: "#194449", sunk: "#0a282d", ink: "#f8e8d0", soft: "#a9c1bc", hair: "#275257",
      accent: "#f3bd92", onAccent: "#2a1206", pick: "#235157",
      sign: "#d7622d", onSign: "#1d0a02", mark: "#f0b487", onMark: "#2a1206", cody: "#ffab80",
      band: "#072024", onBand: "#fbecd3", bandSoft: "#9cb8b4", bandLit: "#1a4247",
      next: "#0a272c", onNext: "#f3e4cc", nextSoft: "#9fb8b4", nextHair: "#214a4f", nextLit: "#13383d",
      bar: "#04171a", onBar: "#fff3e0", barSoft: "#93aeaa", warn: "#ffab8f", ring: "#f8e8d0",
    },
    sun: "#c35522",
    sky: { dawn: ["#8ba6a8", "#f5d8c0", "#fbe9cd"], day: ["#74999a", "#f1e1c3", "#f9eed4"], dusk: ["#2c565d", "#f1ca98", "#f7dcae"], night: ["#0b2731", "#1b4650", "#f0dfb8"] },
  },
};
/** The sky at the top, the sky at the horizon, and the sun or moon, for this mix of light. */
export function skyOf(id, mode, mix) {
  const plum = PLUM[id].map((v) => v * plumAt(mix));
  return [0, 1, 2].map((n) => {
    const hex = blendAll(PHASES.map((p) => [THEMES[id].sky[p][n], mix[p]]), ...plum);
    return mode === "dark" ? blendAll([[hex, 0.86], [THEMES[id].dark.page, 0.14]]) : hex;
  });
}
export const THEME_IDS = Object.keys(THEMES);
