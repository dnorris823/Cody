// The box every page sits in: a header area, then the content. On a computer both keep to
// one grid (see "The page grid" in styles.css), so the left edge stays put between pages.

import {
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import { HeadPrint } from "../themes/SmallPrint.tsx";
import { EditableTitle, type Rename } from "./EditableTitle.tsx";
import { Icon } from "./Icon.tsx";

/** From the first width a page lays out in columns. From the second there is room for a third. */
const ROOMY = 880;
const SPACIOUS = 1150;
type Room = "" | "roomy" | "roomy spacious";
const PageRoom = createContext<Room>("");

/**
 * Whether the page itself is wide. The screen can be while the page isn't, because the menu
 * takes some of it. The page has the class `roomy` then.
 */
export const useRoomy = (): boolean => useContext(PageRoom) !== "";

/** Whether it has room for one column more. The class is `spacious`. */
export const useSpacious = (): boolean => useContext(PageRoom) === "roomy spacious";

/** The page. It holds one `PageHead` and one `.page-body`. */
export function PageBox({ name, children }: { name?: string; children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Room>("");
  useLayoutEffect(() => {
    const el = page.current;
    if (!el) return;
    const measure = () => {
      const wide = el.clientWidth;
      setRoom(wide >= SPACIOUS ? "roomy spacious" : wide >= ROOMY ? "roomy" : "");
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={page} className={["page", name, room].filter(Boolean).join(" ")}>
      <PageRoom.Provider value={room}>{children}</PageRoom.Provider>
    </div>
  );
}

/** A page's title, a line about it, and its buttons. */
export function PageHead({
  title,
  rename,
  intro,
  actions,
  back,
}: {
  title: string;
  /** For a page about one thing with a name: where a new name is saved. */
  rename?: Rename | undefined;
  intro?: ReactNode;
  actions?: ReactNode;
  /** A link above the title, back to the list a details page came from. */
  back?: { to: string; label: string } | undefined;
}) {
  return (
    <header className="page-head">
      <div>
        {back && (
          <Link to={back.to} className="back-link">
            <Icon name="back" size={16} />
            {back.label}
          </Link>
        )}
        {rename ? (
          <EditableTitle title={title} rename={rename} />
        ) : (
          <h1>
            {title}
            {/* The clear sky is beside the title. A details page can have a long one. */}
            {!back && <HeadPrint />}
          </h1>
        )}
        {intro && <p className="intro">{intro}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
