import { useCallback, useEffect, useState } from "react";
import type { NewOp } from "../../shared/groceries.ts";
import { changeGroceries } from "../lib/groceries.ts";

/** What the page just did, and what takes it back. It works with no signal too. */
export interface Said {
  text: string;
  undo?: NewOp[];
}
export type Say = (said: Said | null) => void;

const SHOW_MS = 8000;

export function useSay() {
  const [said, setSaid] = useState<Said | null>(null);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [said]);
  const undo = useCallback(() => {
    if (said?.undo) changeGroceries(said.undo);
    setSaid(null);
  }, [said]);
  return { said, say: setSaid as Say, undo };
}
