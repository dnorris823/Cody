// The first page for a theme with `bare`: a box and a name for each chore, and no more. What
// the page has for everybody else is one tap away, under "Everything else".

import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import type { Chore } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { Row, rowsOf } from "./Row.tsx";
import { useToday } from "./TodayContext.tsx";

/** A full house has dozens waiting. The List has them all. */
const LATER_SHOWN = 20;

const Boxes = ({ items }: { items: ReadonlyArray<{ chore: Chore; done?: boolean }> }) => (
  <ul className="rows">
    {items.map(({ chore, done = false }) => (
      <Row key={chore.id} chore={chore} done={done} minutes={false} />
    ))}
  </ul>
);

function Fold({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="today-fold"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{name}</span>
        <Icon name="down" size={18} />
      </button>
      {open && children}
    </>
  );
}

export function JustList({ children }: { children: ReactNode }) {
  const { chores, list, anyone, rest } = useToday().evening;
  const mine = rowsOf(chores, list).map(({ item, chore }) => ({ chore, done: item.done !== null }));
  const later = rowsOf(chores, rest);
  return (
    <>
      {mine.length > 0 ? <Boxes items={mine} /> : <p className="just-none">Nothing tonight.</p>}
      {anyone.length > 0 && (
        <>
          <h3>Anyone</h3>
          <Boxes items={rowsOf(chores, anyone)} />
        </>
      )}
      {later.length > 0 && (
        <Fold name="Later">
          <Boxes items={later.slice(0, LATER_SHOWN)} />
          {later.length > LATER_SHOWN && (
            <Link className="today-link rest-more" to="/list?view=waiting">
              The others are on the List
            </Link>
          )}
        </Fold>
      )}
      <Fold name="Everything else">{children}</Fold>
    </>
  );
}
