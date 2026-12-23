// What Jet Age v2 draws its own way. The registry loads this file only while the
// theme is on, and the styles and the globe come with it.

import type { ThemeParts } from "../parts.ts";
import { BoardRow } from "./BoardRow.tsx";
import { ChoreBoard } from "./ChoreBoard.tsx";
import { Family } from "./Family.tsx";
import { Shell } from "./Shell.tsx";
import { Summary } from "./Summary.tsx";
import { Teleprinter } from "./Teleprinter.tsx";
import "./desk.css";
import "./board.css";
import "./controls.css";
import "./printer.css";
import "./pages.css";

export const parts: ThemeParts = {
  Shell,
  ChoreRow: BoardRow,
  ChoreList: ChoreBoard,
  Chat: Teleprinter,
  pages: { "/": Summary, "/family": Family },
};
