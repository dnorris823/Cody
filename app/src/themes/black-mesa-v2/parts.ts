import type { ThemeParts } from "../parts.ts";
import { BreakerRow } from "./BreakerRow.tsx";
import { Facility } from "./Facility.tsx";
import { SummaryPage } from "./SummaryPage.tsx";
import "./theme.css";

export const parts: ThemeParts = {
  Shell: Facility,
  ChoreRow: BreakerRow,
  pages: { "/": SummaryPage },
};
