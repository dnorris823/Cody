// What somebody changed on "Your brief" and hasn't saved, kept in this browser. So a long prompt
// is still there after they leave the page, lose the signal or close the app.

import { useEffect, useRef, useState } from "react";
import { type BriefForm, NO_CHOICES, sameForm, tidyForm } from "../../shared/briefs.ts";
import type { BriefKind } from "../../shared/types.ts";

interface Kept {
  form: BriefForm;
  /** What was saved when they started, to see a change from another device. */
  from: BriefForm;
}

const keyFor = (userId: number, kind: BriefKind) => `cody-brief-${userId}-${kind}`;

function read(userId: number, kind: BriefKind): Kept | null {
  try {
    const raw = localStorage.getItem(keyFor(userId, kind));
    if (raw === null) return null;
    const kept = JSON.parse(raw) as Kept;
    // A form from an older version of the app may miss a field.
    return {
      form: { ...NO_CHOICES, ...kept.form },
      from: { ...NO_CHOICES, ...kept.from },
    };
  } catch {
    return null;
  }
}

function write(userId: number, kind: BriefKind, kept: Kept | null): void {
  try {
    if (kept === null) localStorage.removeItem(keyFor(userId, kind));
    else localStorage.setItem(keyFor(userId, kind), JSON.stringify(kept));
  } catch {
    // Private browsing. The page still has it while it is open.
  }
}

/** Whether somebody changed something on the settings page and didn't save it. */
export const hasDraft = (userId: number, kind: BriefKind): boolean => read(userId, kind) !== null;

export interface Draft {
  form: BriefForm;
  /** There is something to save. */
  changed: boolean;
  /** It was saved somewhere else since they started here. */
  elsewhere: boolean;
  change: (patch: Partial<BriefForm>) => void;
  /** Go back to what is saved. */
  drop: () => void;
  /** It was saved. The draft goes once the page has the new answer, so nothing jumps. */
  settle: () => void;
}

/** One brief's choices as they are on the screen. Mount it once for each brief. */
export function useDraft(userId: number, kind: BriefKind, saved: BriefForm): Draft {
  const [kept, setKept] = useState(() => read(userId, kind));
  const keep = (next: Kept | null) => {
    setKept(next);
    write(userId, kind, next);
  };
  const answer = JSON.stringify(saved);
  const settling = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new answer ends the draft.
  useEffect(() => {
    if (settling.current === null || settling.current === answer) return;
    settling.current = null;
    keep(null);
  }, [answer]);
  const form = kept?.form ?? saved;
  const changed = kept !== null && !sameForm(kind, form, saved);
  return {
    form,
    changed,
    elsewhere: changed && !sameForm(kind, kept.from, saved),
    change(patch) {
      const next = { ...form, ...patch };
      const from = kept && changed ? kept.from : saved;
      // Back where they started, there is nothing to keep.
      const same = JSON.stringify(tidyForm(kind, next)) === JSON.stringify(tidyForm(kind, saved));
      setKept({ form: next, from });
      write(userId, kind, same ? null : { form: next, from });
    },
    drop: () => keep(null),
    settle: () => {
      // Off the device at once. Somebody who leaves the page now has nothing left to save.
      write(userId, kind, null);
      settling.current = answer;
    },
  };
}
