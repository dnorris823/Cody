import type { ComponentType, ReactNode } from "react";
import type { Area, Chore } from "../../shared/types.ts";
import type { ChatPartProps } from "../components/ChatParts.tsx";
import type { SortOrder } from "../lib/choreList.ts";

// The parts of the app a theme may draw its own way. Most themes need none of
// this: tokens, CSS and the touches in touches.ts are enough. A theme with a
// layout of its own sets `parts` in its registry entry. That is a function, so
// the code, the styles and the pictures only load while the theme is on screen.
// See "A theme with its own layout" in app/DESIGN.md.

export interface ShellProps {
  /** The page for the current address. */
  children: ReactNode;
}

export interface ChoreRowProps {
  chore: Chore;
  /** A short list that shows one person's chores, such as on Summary. */
  compact?: boolean;
  /** Set when the list mixes areas. */
  areaName?: string | undefined;
  /** A button that takes the place of Start, such as "I'll take it". */
  action?: ReactNode;
}

export interface ChoreListProps {
  /** The chores to show, already filtered and in order. */
  chores: readonly Chore[];
  areas: readonly Area[];
  sort: SortOrder;
}

export interface ThemeParts {
  /**
   * Replaces the sidebar, the bottom bar and the frame around the page. It stays
   * mounted while pages change, so a picture in it can move from page to page.
   */
  Shell?: ComponentType<ShellProps>;
  /** Pages the theme draws itself, by their path in pages/registry.tsx. */
  pages?: Partial<Record<string, ComponentType>>;
  /** One chore in any list. Use `useChoreRow` for what its buttons do. */
  ChoreRow?: ComponentType<ChoreRowProps>;
  /** The list on the Chores tab, under its filters. */
  ChoreList?: ComponentType<ChoreListProps>;
  /**
   * The chat with Cody: its button and its panel. It stays mounted, closed or
   * open. Put it together from components/ChatParts.tsx, and leave none out.
   */
  Chat?: ComponentType<ChatPartProps>;
}

/** What a theme with no parts of its own gets. */
export const NO_PARTS: ThemeParts = {};

/**
 * A theme's parts. A theme that fails to load gets none, so the app's own layout
 * shows in the theme's colours and nobody is locked out of their chores by a
 * lost connection.
 */
export async function loadParts(load: () => Promise<ThemeParts>): Promise<ThemeParts> {
  try {
    return await load();
  } catch {
    return NO_PARTS;
  }
}
