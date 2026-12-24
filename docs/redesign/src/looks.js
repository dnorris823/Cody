// The three looks. Every color is here, so measure/contrast.mjs can check them.
//
// `bands` are the six days after today, then everything later. Text sits on all
// of them. `sky`, `far`, `mid`, `near`, `snow` and the rest color the pictures.

export const LOOKS = {
  cascade: {
    name: "Cascade",
    modes: { light: "Day", dark: "Night" },
    font: '"Signika Variable", "Trebuchet MS", sans-serif',
    base: 15.6,
    light: {
      canvas: "#e9e4d4", surface: "#f3eee0", sunk: "#dbd8c6", text: "#232e27", muted: "#53594a", line: "#c6c2aa",
      accent: "#2c5140", onAccent: "#f6f1e3", accentSoft: "#d6decb", cody: "#93401b", codyFill: "#b1522a", onCody: "#fff6e6",
      good: "#2f6140", bad: "#93300f", scrim: "rgb(35 46 39 / .45)", ring: "#f3eee0",
      bands: ["#dfdfcd", "#d5d8c5", "#cbd1bc", "#c1cab3", "#b8c2aa", "#afbba1", "#a6b399"], onBand: "#1c2620", mutedBand: "#363f30", badBand: "#6f200a",
      bar: "#2c3f34", onBar: "#c3cdb6", onBarOn: "#fff6e6",
      sky: "#d9c49a", sky2: "#e6d9b9", disc: "#bc5a2e", cloud: "#efe6cf", snow: "#f6f1e2", snowShade: "#93a099", rock: "#6d7a6c", rockLit: "#8a9181", far: "#b3b79c", mid: "#8b9a7d", near: "#5c715c", front: "#33493b", sign: "#4d4029", onSign: "#f3ead2", window: "#e6d9b9", kelp: "#6f7434", kelpDark: "#5c715c", leafLit: "#bc5a2e",
    },
    dark: {
      canvas: "#222d28", surface: "#2a3730", sunk: "#1b2520", text: "#ece5d0", muted: "#b2b7a1", line: "#41504a",
      accent: "#b7cb9c", onAccent: "#1b2720", accentSoft: "#364a3e", cody: "#eb9a68", codyFill: "#cf6a37", onCody: "#1d0f07",
      good: "#9ccf9d", bad: "#f2a184", scrim: "rgb(8 14 11 / .6)", ring: "#ece5d0",
      bands: ["#2f3e36", "#2a3831", "#25322b", "#202b25", "#1c2620", "#18211c", "#151d19"], onBand: "#e9e2cd", mutedBand: "#aeb39d", badBand: "#f2a184",
      bar: "#101814", onBar: "#a3ad97", onBarOn: "#fff6e6",
      sky: "#33474a", sky2: "#4d5f5a", disc: "#eadcb6", cloud: "#5c6b63", snow: "#c9d0c4", snowShade: "#71857f", rock: "#3d4f4a", rockLit: "#526560", far: "#455a54", mid: "#374a43", near: "#2b3b34", front: "#1a251f", sign: "#c3a873", onSign: "#241c0e", window: "#e7c27a", kelp: "#8a8f4e", kelpDark: "#374a43", leafLit: "#cf6a37",
    },
  },
  sound: {
    name: "Sound",
    modes: { light: "Above water", dark: "Below water" },
    font: '"Piazzolla Variable", Georgia, serif',
    base: 14.9,
    light: {
      canvas: "#f4edd4", surface: "#fbf6e5", sunk: "#e8dfbf", text: "#20303a", muted: "#54616a", line: "#d9cda2",
      accent: "#28506d", onAccent: "#fbf6e5", accentSoft: "#dbe4e3", cody: "#765400", codyFill: "#dcae45", onCody: "#20303a",
      good: "#33613d", bad: "#8d1d5f", scrim: "rgb(32 48 58 / .45)", ring: "#fbf6e5",
      bands: ["#dde6e6", "#d1dde0", "#c6d4da", "#bbccd4", "#b0c3cd", "#a6bac6", "#9cb2bf"], onBand: "#182832", mutedBand: "#2c3f4c", badBand: "#74124c",
      bar: "#2e4351", onBar: "#c3d0d6", onBarOn: "#fff3cf",
      sky: "#e7cf86", sky2: "#f1e2ae", disc: "#f7ecc6", cloud: "#f8f0d6", snow: "#f3f0e2", snowShade: "#a9b3b6", rock: "#7f8f97", rockLit: "#97a3a6", far: "#aeb7b4", mid: "#84958f", near: "#56695f", front: "#33463f", sign: "#28506d", onSign: "#fbf6e5", window: "#f6dc8e", kelp: "#6a6b2c", kelpDark: "#a5822f", leafLit: "#b8862c",
    },
    dark: {
      canvas: "#20343c", surface: "#284049", sunk: "#192a31", text: "#ebe6cd", muted: "#a9bbbd", line: "#3d565f",
      accent: "#a6d3da", onAccent: "#12262d", accentSoft: "#2f4d57", cody: "#ecc66e", codyFill: "#e0b04a", onCody: "#241a05",
      good: "#a3cf9a", bad: "#f3a6c8", scrim: "rgb(8 18 22 / .6)", ring: "#ebe6cd",
      bands: ["#294650", "#243e47", "#1f363f", "#1b2f37", "#172830", "#142329", "#111e24"], onBand: "#e6e1c9", mutedBand: "#a7b9bb", badBand: "#f3a6c8",
      bar: "#0d171c", onBar: "#98acb0", onBarOn: "#ffeebf",
      sky: "#2f4d57", sky2: "#3e606a", disc: "#c9d6bd", cloud: "#46656c", snow: "#a9bdb9", snowShade: "#5f7b7f", rock: "#395259", rockLit: "#48636a", far: "#3b5a63", mid: "#2f4b54", near: "#263e46", front: "#16262c", sign: "#d2a95a", onSign: "#1c1607", window: "#f0c96f", kelp: "#c99b48", kelpDark: "#6f7f45", leafLit: "#c99b48",
    },
  },
  madrona: {
    name: "Madrona",
    modes: { light: "Overcast", dark: "Dusk" },
    font: '"Barlow Semi Condensed", "Arial Narrow", sans-serif',
    base: 16.6,
    light: {
      canvas: "#e9e8e2", surface: "#f5f4ef", sunk: "#dadad3", text: "#10292f", muted: "#4c5a5b", line: "#c1c7c3",
      accent: "#0e4b56", onAccent: "#f5f4ef", accentSoft: "#d0dfde", cody: "#943c14", codyFill: "#b34d22", onCody: "#fff4e6",
      good: "#255f48", bad: "#9c2f10", scrim: "rgb(16 41 47 / .45)", ring: "#f5f4ef",
      bands: ["#dce2df", "#d0dad8", "#c5d2d0", "#bacaca", "#b0c2c3", "#a6babc", "#9cb2b5"], onBand: "#0b2228", mutedBand: "#273d42", badBand: "#742007",
      bar: "#123b43", onBar: "#b6cbca", onBarOn: "#fff4e6",
      sky: "#c9ced0", sky2: "#dcddd8", disc: "#f2efe4", cloud: "#eeece4", snow: "#f7f5ee", snowShade: "#93a4a8", rock: "#6f8287", rockLit: "#8d9b9b", far: "#a9b7b8", mid: "#7c9194", near: "#45636a", front: "#1c434b", sign: "#a5461d", onSign: "#fff4e6", window: "#f4e3b8", kelp: "#6a6b2c", kelpDark: "#45636a", leafLit: "#b34d22",
    },
    dark: {
      canvas: "#113840", surface: "#19454e", sunk: "#0c2b32", text: "#f3e6d2", muted: "#a9bfbc", line: "#2f5a62",
      accent: "#f2be97", onAccent: "#2b1509", accentSoft: "#235059", cody: "#f0986b", codyFill: "#cb5a2c", onCody: "#1c0a03",
      good: "#9fd1ab", bad: "#ffa98a", scrim: "rgb(2 18 21 / .6)", ring: "#f3e6d2",
      bands: ["#17454e", "#143d46", "#11363e", "#0e2f36", "#0b282f", "#092228", "#071d22"], onBand: "#efe2ce", mutedBand: "#a6bcb9", badBand: "#ffa98a",
      bar: "#04191d", onBar: "#93adab", onBarOn: "#ffe9d2",
      sky: "#1c4d57", sky2: "#d9b58b", disc: "#f0d6ae", cloud: "#c4603a", snow: "#f0dcc0", snowShade: "#6d8488", rock: "#8d4a30", rockLit: "#b8623c", far: "#5d7a7d", mid: "#335a61", near: "#1d434b", front: "#0c2b32", sign: "#cb6a3c", onSign: "#1c0a03", window: "#f7d290", kelp: "#a5822f", kelpDark: "#335a61", leafLit: "#d9693a",
    },
  },
};
