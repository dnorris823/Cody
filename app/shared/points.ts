// The numbers behind a chore's points (issue 135). server/bounty.ts applies
// them, and the Perks page explains them, so both read them from here.

import type { Energy } from "./types.ts";

/** The most one completion can pay. */
export const POINTS_CAP = 15;
export const EFFORT_POINTS: Record<Energy, number> = { low: 1, medium: 2, high: 3 };
/** Minutes of estimate per size point. */
export const SIZE_STEP_MINUTES = 15;
/** The most size can add, from a learned estimate. */
export const SIZE_MAX = 4;
/** A typed guess counts for at most this much, so inflating one pays little. */
export const SIZE_MAX_TYPED = 1;
export const ON_TIME_POINTS = 1;
/** Rescue pays 1 a day past due, up to this. */
export const RESCUE_MAX = 5;
export const TOGETHER_POINTS = 1;
/** The most one tag can add, and the most all of a chore's tags add together. */
export const TAG_POINTS_MAX = 3;
export const WELCOME_BACK_POINTS = 2;
