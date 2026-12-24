// The three themes. Every color is here, so measure/contrast.mjs can check them.
//
// The page is in two halves. `page` is tonight, `next` is what is coming, and `band`
// is the line of seven days between them. `inks` color the pictures, once for each
// phase of the day, and light.ts mixes them by the clock.

const inks = (names, rows) => Object.fromEntries(Object.entries(rows).map(([phase, list]) => [phase, Object.fromEntries(list.trim().split(/\s+/).map((c, n) => [names[n], `#${c}`]))]));

const WONDER = ["sky", "sky2", "disc", "cloud", "cloud2", "snow", "snowShade", "rock", "rockLit", "far", "mid", "near", "front", "bird", "mist", "window"];
const HARO = ["sky", "sky2", "disc", "cloud", "cloud2", "snow", "snowShade", "rock", "rockLit", "far", "mid", "near", "front", "water", "water2", "glint", "orca", "saddle", "bird", "tower", "towerShade", "window", "kelp", "kelpDark"];
const RICH = ["sky", "sky2", "disc", "cloud", "cloud2", "streak", "snow", "snowShade", "rock", "rockLit", "far", "mid", "near", "front", "water", "water2", "glint", "hull", "house", "window", "leafLit", "leaf", "bird"];

export const THEMES = {
  wonderland: {
    name: "Wonderland",
    about: "The trail around Mount Rainier",
    font: '"Signika Variable", "Trebuchet MS", sans-serif',
    base: 16,
    light: {
      page: "#e9dcc2", raised: "#f4ead5", sunk: "#dccdae", ink: "#28302a", soft: "#5a5743", hair: "#cbb994",
      accent: "#2c5140", onAccent: "#f7eedb", pick: "#cfd3b2",
      sign: "#5b3c22", onSign: "#f8ead0", mark: "#b44e24", onMark: "#fff3e2", cody: "#8c3a15",
      band: "#2b4537", onBand: "#f6ecd6", bandSoft: "#bfcbb0", bandLit: "#3f5c4b",
      next: "#cfd2b1", onNext: "#22302a", nextSoft: "#47523f", nextHair: "#b0b78f", nextLit: "#dcdec2",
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
    inks: inks(WONDER, {
      dawn: "e2b9a0 f0d5b8 cf6238 f8e6d3 e9c9b0 f9e8d9 b3a49b 837f7a b59f8b c0a994 909182 5f6d60 32453a 3a4038 f3dcc6 f6dfae",
      day: "d8bb92 e8d4b0 bd5527 f3e7cd e3cda6 f6efdf b4b39b 7b8875 a2a88d b5b495 86967c 5a705d 2f4638 2f3a33 ead9b9 f6dfae",
      dusk: "c98d5f e6b27c a63c1b f2cfa3 c08c67 f5d8b6 8f7c77 5b5c58 a4704f a07f63 6b6c59 415249 21332b 241f1a e3b184 f8d48a",
      night: "22343a 33494c eedfb8 43585b 364a4e bccac8 6b8188 32464a 475d60 3a4f52 2c403f 20322f 131e1a 0d1614 3f5557 f5c977",
    }),
  },
  "haro-strait": {
    name: "Haro Strait",
    about: "The water west of San Juan Island",
    font: '"Piazzolla Variable", Georgia, serif',
    base: 15.4,
    light: {
      page: "#e4eae6", raised: "#f6edcf", sunk: "#d3ddda", ink: "#1b2f3b", soft: "#4d606a", hair: "#bccbca",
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
    inks: inks(HARO, {
      dawn: "e4bfae f5dfc4 fbe4c4 f9e8db c9b2ad f7e8da a6a5ac 7d8690 a89b99 b0aeac 82908f 576a68 2c3e3b 8f9da9 6b8391 f4d8bd 16232a c9d0cd 4a4743 f7efe2 c6bfb6 f3cf6a a97d30 6c6f3b",
      day: "e8cc80 f5e5b3 fcf2cf f9efd5 c9c2a9 f4f1e3 a3adb0 7b8990 99a4a5 abb4af 80928d 556b65 2b3e39 7d97a3 5b7c8b eedfab 16232a cdd4d1 4a4f48 f7f2e4 c1c3b8 f3cf6a b5862e 6e7338",
      dusk: "d6894a f1bb6a f8d88f f3c991 9c7a76 f3d3ab 868490 5a6672 917d76 8b8381 5e6b73 3b4e56 1b2b31 5c7484 3b5768 f5bb68 0e191f c0a98e 2b2a2c f0d9b4 9d938d ffd980 9c6c26 595d36",
      night: "1a2e42 2a4459 eee7c8 3a5367 2a4155 a3b7c4 5d7587 2d4353 3d5567 31495b 243a4a 1a2d3b 0d1a24 203a4d 162b3a 7a95a0 08121a 7c919b 0a141c ccd3cd 7c8d93 ffdf8a 5e5430 33432f",
    }),
  },
  "rich-passage": {
    name: "Rich Passage",
    about: "The narrows on the way to Bremerton",
    font: '"Barlow Semi Condensed", "Arial Narrow", sans-serif',
    base: 17,
    light: {
      page: "#f1ebdf", raised: "#fbf7ee", sunk: "#e2dccf", ink: "#10292d", soft: "#4e5b5a", hair: "#cfcabb",
      accent: "#0f4c52", onAccent: "#fbf3e4", pick: "#cfdfda",
      sign: "#b8481c", onSign: "#fff5e8", mark: "#0f4c52", onMark: "#fbf3e4", cody: "#95370f",
      band: "#0f4147", onBand: "#fbf1df", bandSoft: "#afcbc8", bandLit: "#1f5a60",
      next: "#d5dfda", onNext: "#0d262b", nextSoft: "#3b5152", nextHair: "#a9bdb8", nextLit: "#e4ebe6",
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
    inks: inks(RICH, {
      dawn: "8ba6a8 f5d8c0 fbe9cd f9e8d6 dcc3b0 e08b66 f8ebdc 94a1a6 71828a c58a6c a9b3b0 678284 3b5c60 13373c 6e8e92 3c6a71 f3d6bd 103a3d f8efe0 1d4a4e c4653a 1f4c4d 5a3a30",
      day: "74999a f1e1c3 f9eed4 f8edd6 d6cab2 cf6b38 f8f1e3 8fa0a2 6a7e82 b97250 9eb1ae 5d7b7c 33575a 10353a 5b8184 306067 eedebb 0f3a3d f8f0df 1d4a4e c35522 1b4849 5a3122",
      dusk: "2c565d f1ca98 f7dcae f3dcb2 bd9470 c94e20 f6e1c2 6c7f86 4a5c64 b0522b 6d8385 395b60 1d4248 0a262b 3c656c 1a4249 f3c88f 08262a f7e5c8 ffd88c d2602a 143b3e 4a1e10",
      night: "0b2731 1b4650 f0dfb8 2c545d 1d414a 6a4038 a9bcbd 5b757b 254249 57413b 2b4d54 1d3e45 122f35 061a1e 143b43 0c2a30 6c8b89 04161a a9b8b0 ffdb8c 7a4326 0f3134 071d21",
    }),
  },
};
export const THEME_IDS = Object.keys(THEMES);
