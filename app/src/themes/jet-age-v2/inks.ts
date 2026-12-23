// The inks the globe is printed and drawn in. Light is the globe by day with its
// lamp off. Dark is the same globe lit. The land colours match --ja2-land-* in
// desk.css. Amber is the one warm colour, and it only ever means a lamp.

import type { Mode } from "../../../shared/themes.ts";

export interface Inks {
  sea: string;
  grid: string;
  shoal: readonly [string, string, string];
  land: readonly string[];
  islands: string;
  /** Country names, one for each land colour. */
  name: readonly string[];
  /** Airport codes, one for each land colour. */
  code: readonly string[];
  seaCode: string;
  seaName: string;
  shade: string;
  casing: string;
  hole: string;
  pin: string;
  shadow: string;
  steel: readonly [string, string, string];
  tick: string;
  sky: readonly [string, string];
}

/** The colour of the lamp inside the globe. */
export const GLOW = "#ffbf6b";
export const LIT = { core: "rgba(255, 240, 200, 0.95)", edge: "rgba(255, 215, 140, 0)" };

export const INKS: Record<Mode, Inks> = {
  light: {
    sea: "#0b5a8f",
    grid: "#1d6a9d",
    shoal: ["#4fa3cf", "#2c85b8", "#186fa4"],
    land: ["#c0e585", "#2bc4de", "#f4fafc", "#9db8d1", "#53b390", "#ffc857"],
    islands: "#f4fafc",
    name: ["#01385c", "#01385c", "#01426a", "#01385c", "#012c4a", "#01385c"],
    code: ["#012c4a", "#012c4a", "#01385c", "#012c4a", "#011f35", "#012c4a"],
    seaCode: "#ffffff",
    seaName: "#a9d6ea",
    shade: "#5c7396",
    casing: "#ffffff",
    hole: "#ffffff",
    pin: "#012c4a",
    shadow: "#011f35",
    steel: ["#ffffff", "#b4c6d2", "#6f8a9c"],
    tick: "#33566d",
    sky: ["#c6e4f1", "#f1f9fb"],
  },
  dark: {
    sea: "#0c6fae",
    grid: "#2283bd",
    shoal: ["#4fb2dc", "#3297ca", "#1c82bb"],
    land: ["#cbe882", "#46cfe0", "#eaf0ea", "#9fb9cf", "#5fc79c", "#ffc457"],
    islands: "#eaf0ea",
    name: ["#123a2c", "#013a4c", "#3c3a30", "#0d2f48", "#02372a", "#4a3208"],
    code: ["#0b2a1e", "#012a38", "#2a2820", "#082338", "#02281e", "#362404"],
    seaCode: "#ffffff",
    seaName: "#bfe6f5",
    shade: "#000000",
    casing: "#ffe9c4",
    hole: "#fff3d6",
    pin: "#04233a",
    shadow: "#01101c",
    steel: ["#d6a873", "#42576a", "#0c2030"],
    tick: "#f0cf9f",
    sky: ["#010f1f", "#062a41"],
  },
};
