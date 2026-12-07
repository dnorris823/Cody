// Steps on a big chore (issue 90). Used by the server and the frontend.

/** The most steps one chore can have, and the longest step. */
export const MAX_STEPS = 20;
export const MAX_STEP_LENGTH = 100;

/** How finely Cody breaks a chore down. */
export const STEP_DETAILS = ["few", "some", "many"] as const;
export type StepDetail = (typeof STEP_DETAILS)[number];

/** How many steps each detail level asks for. The button and the chat tool both use these. */
export const DETAIL_STEPS: Record<StepDetail, string> = {
  few: "3 or 4",
  some: "5 to 7",
  many: "8 to 12",
};

export const DETAIL_LABEL: Record<StepDetail, string> = {
  few: "A few steps",
  some: "Some steps",
  many: "Many small steps",
};

/**
 * Tidy a list of steps: trim them, drop blanks and repeats, cut long ones to
 * `MAX_STEP_LENGTH`, and keep at most `MAX_STEPS`.
 */
export function cleanSteps(steps: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of steps) {
    const step = raw.replace(/\s+/g, " ").trim().slice(0, MAX_STEP_LENGTH).trim();
    const key = step.toLowerCase();
    if (step === "" || seen.has(key)) continue;
    seen.add(key);
    out.push(step);
    if (out.length === MAX_STEPS) break;
  }
  return out;
}
