import { useEffect, useRef } from "react";

/** Where a chore was let go: on a day, or on somebody's evening. */
export type DropPlace = { kind: "day"; date: string } | { kind: "who"; userId: number };

/** What a list puts on an element so a chore can be picked up there. */
export const dragProps = (choreId: number) => ({ "data-drag": choreId });
/** What makes an element a place to let one go. */
export const dropProps = (place: DropPlace) => ({
  "data-drop": place.kind === "day" ? `day:${place.date}` : `who:${place.userId}`,
});

function placeOf(value: string | undefined): DropPlace | null {
  const [kind, at] = (value ?? "").split(/:(.*)/);
  if (kind === "day" && at) return { kind, date: at };
  return kind === "who" && at ? { kind, userId: Number(at) } : null;
}

/** The pointer moves this far before a press counts as a drag, so a click stays a click. */
const SLACK = 6;

/**
 * Drags chores with a mouse. A finger scrolls instead, and the chore's card moves it too.
 * Escape lets go without moving anything.
 */
export function useDrag(enabled: boolean, onDrop: (choreId: number, place: DropPlace) => void) {
  const drop = useRef(onDrop);
  drop.current = onDrop;

  useEffect(() => {
    if (!enabled) return;
    let held: { id: number; from: HTMLElement; x: number; y: number; ghost: HTMLElement | null };
    let active = false;
    let over: HTMLElement | null = null;

    const target = (e: PointerEvent) =>
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-drop]") ?? null;
    const mark = (next: HTMLElement | null) => {
      if (next === over) return;
      over?.classList.remove("drop-here");
      next?.classList.add("drop-here");
      over = next;
    };
    const end = () => {
      if (!active) return;
      active = false;
      held.ghost?.remove();
      held.from.classList.remove("dragged");
      document.body.classList.remove("dragging");
      mark(null);
    };
    const down = (e: PointerEvent) => {
      const from = (e.target as HTMLElement).closest<HTMLElement>("[data-drag]");
      if (!from || e.button !== 0 || e.pointerType !== "mouse") return;
      held = { id: Number(from.dataset.drag), from, x: e.clientX, y: e.clientY, ghost: null };
      active = true;
    };
    const move = (e: PointerEvent) => {
      if (!active) return;
      if (!held.ghost) {
        if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < SLACK) return;
        const ghost = document.createElement("div");
        ghost.className = "drag-ghost";
        ghost.textContent = held.from.dataset.dragName ?? held.from.textContent;
        // In the page, so it has the theme's paper and letters.
        held.from.closest(".today")?.append(ghost);
        held.ghost = ghost;
        held.from.classList.add("dragged");
        document.body.classList.add("dragging");
      }
      e.preventDefault();
      held.ghost.style.transform = `translate(${e.clientX + 10}px, ${e.clientY - 14}px)`;
      mark(target(e));
    };
    const up = (e: PointerEvent) => {
      if (!active) return;
      const moved = held.ghost !== null;
      const place = moved ? placeOf(target(e)?.dataset.drop) : null;
      const { id } = held;
      end();
      if (!moved) return;
      // The click that follows a drag must not open the chore.
      const stop = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      window.addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", stop, { capture: true }), 0);
      if (place) drop.current(id, place);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && end();
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", end);
    document.addEventListener("keydown", key);
    return () => {
      end();
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", end);
      document.removeEventListener("keydown", key);
    };
  }, [enabled]);
}
