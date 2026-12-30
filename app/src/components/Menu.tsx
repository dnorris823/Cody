// Every page, one tap away. On a computer the menu is always there, down the left side. On
// a phone it slides up from the bar, over the page you are on. Both read pages/registry.tsx.

import { type CSSProperties, type RefObject, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { openAdd } from "../lib/addBox.ts";
import { usePages } from "../lib/usePages.ts";
import { MENU_GROUPS, MENU_HASH, pages } from "../pages/registry.tsx";
import { Icon } from "./Icon.tsx";
import { isHere, PageLink } from "./PageLink.tsx";
import { Sheet } from "./Sheet.tsx";

/** The pages in their groups. `onPick` hears a tap on any of them. */
function MenuLinks({ onPick }: { onPick?: () => void }) {
  const mine = usePages();
  const links = mine.filter((p) => MENU_GROUPS.some(({ navs }) => navs.includes(p.nav)));
  return (
    // How many there are says how high each one can be. See --menu-row.
    <div className="page-menu" style={{ "--links": links.length } as CSSProperties}>
      {MENU_GROUPS.map(({ title, navs }) => (
        <section key={title ?? "first"} className="menu-group">
          {title && <h3>{title}</h3>}
          <ul>
            {links
              .filter((p) => navs.includes(p.nav))
              .map((p) => (
                <li key={p.path}>
                  <PageLink page={p} onClick={onPick}>
                    <Icon name={p.icon} />
                    <span>{p.short ?? p.title}</span>
                  </PageLink>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** An old link to the page that listed the others asks for the menu. Then its address goes. */
function useAskedFor(open?: (yes: true) => void) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (hash !== MENU_HASH) return;
    open?.(true);
    navigate(pathname + search, { replace: true });
  }, [hash, pathname, search, navigate, open]);
}

/**
 * The menu on a computer: Add at the top, every page, and room for the chat button at the
 * foot.
 */
export function SideMenu() {
  useAskedFor();
  return (
    <nav className="sidemenu" aria-label="Main">
      <span className="brand">Cody</span>
      <button type="button" className="sidemenu-add" onClick={() => openAdd()}>
        <Icon name="plus" size={20} />
        <span>
          Add<span className="sidemenu-more"> anything</span>
        </span>
      </button>
      <MenuLinks />
    </nav>
  );
}

/** The first stop for the Tab key, so nobody has to go through the whole menu every time. */
export function SkipLink({ to }: { to: RefObject<HTMLElement | null> }) {
  return (
    <button type="button" className="skip-link" onClick={() => to.current?.focus()}>
      Skip the menu
    </button>
  );
}

/** "Menu" in the bar on a phone, and the sheet it opens. */
export function MenuButton() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const inBar = pages.some((p) => p.nav === "bar" && isHere(p, pathname));
  useAskedFor(setOpen);
  return (
    <>
      <button
        type="button"
        className={inBar ? undefined : "active"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Icon name="menu" />
        <span>Menu</span>
      </button>
      {/* At the root of the page, so the bar's own look doesn't reach into it. */}
      {open &&
        createPortal(
          <Sheet title="Menu" onClose={() => setOpen(false)}>
            <MenuLinks onPick={() => setOpen(false)} />
          </Sheet>,
          document.body,
        )}
    </>
  );
}
