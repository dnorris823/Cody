import { createContext, type ReactNode, useContext } from "react";
import { Link } from "react-router";
import { choreLink } from "./ChoreRow.tsx";

/** Opens a chore's card over the page. Null on a page that has none. */
export const OpenChore = createContext<((id: number) => void) | null>(null);

/** A chore's name, or a button about it. It opens the card where there is one, else the page. */
export function ChoreName({
  id,
  className,
  label,
  children,
}: {
  id: number;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const open = useContext(OpenChore);
  if (!open) {
    return (
      <Link to={choreLink(id)} className={className} aria-label={label}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={className} aria-label={label} onClick={() => open(id)}>
      {children}
    </button>
  );
}
