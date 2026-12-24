import { createContext, type ReactNode, useContext } from "react";
import type { Handoff, Tonight } from "../../shared/types.ts";
import type { useDo } from "./useDo.ts";

/** What opens over the page. */
export type Opened =
  | { kind: "chore"; id: number }
  | { kind: "time" }
  /** Somebody else's evening. */
  | { kind: "person"; id: number };

export interface TodayValue extends ReturnType<typeof useDo> {
  evening: Tonight;
  /** What other people ask you to take, and wait to hear about. */
  asks: Handoff[];
  open: (what: Opened | null) => void;
  nameOf: (id: number | null) => string;
}

const TodayContext = createContext<TodayValue | null>(null);

export function TodayProvider({ value, children }: { value: TodayValue; children: ReactNode }) {
  return <TodayContext.Provider value={value}>{children}</TodayContext.Provider>;
}

/** The evening, and what every part of the page can do with it. */
export function useToday(): TodayValue {
  const value = useContext(TodayContext);
  if (!value) throw new Error("useToday outside TodayProvider");
  return value;
}
