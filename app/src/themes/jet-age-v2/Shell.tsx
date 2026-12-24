// The dispatch desk: the window with the globe, the instruments under it, the
// page, and a row of lit keys. On a desktop the window stands on the left.

import { Fragment, useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { useLocation } from "react-router";
import { PageLink } from "../../components/PageLink.tsx";
import { openAdd } from "../../lib/addBox.ts";
import { useSession } from "../../lib/session.tsx";
import { usePages } from "../../lib/usePages.ts";
import type { ShellProps } from "../parts.ts";
import { setDesk, useDesk } from "./desk.ts";
import { AirSign, Dials, FlipClock, LampSwitch, MinimumSign } from "./Instruments.tsx";
import { HouseContext, useLoadedHouse } from "./useHouse.ts";
import { DESKTOP, placeOf } from "./views.ts";
import { Window } from "./Window.tsx";

function subscribeWidth(onChange: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
export const useDesktop = () =>
  useSyncExternalStore(
    subscribeWidth,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );

export function Shell({ children }: ShellProps) {
  const house = useLoadedHouse();
  const desktop = useDesktop();
  const { pathname } = useLocation();
  const { sill } = useDesk();
  const { scene } = placeOf(pathname);

  // A new page starts with nothing opened.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page is what changed
  useEffect(() => setDesk({ open: null, who: null }), [pathname]);

  // The chat and the notices sit outside this frame. They read the page from here.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.scene = scene;
    return () => {
      delete root.dataset.scene;
    };
  }, [scene]);

  const { summary, areas } = house.house ?? {};
  return (
    <HouseContext value={house}>
      <div className="ja2" data-scene={scene} data-cody={sill === null ? undefined : ""}>
        <Window desktop={desktop} />
        <section className="ja2-console" aria-label="Tonight">
          {desktop && areas && <Dials areas={areas} colourOf={house.colourOf} />}
          <MinimumSign minimum={summary?.minimum} />
          {desktop && <AirSign sessions={house.sessions} />}
          <FlipClock />
          <LampSwitch />
        </section>
        <main className="ja2-page">{children}</main>
        <Keys />
      </div>
    </HouseContext>
  );
}

/** The lit key row. The pilot light is on over the page you are on. */
function Keys() {
  const { me } = useSession();
  const pages = usePages();
  const group = (nav: "bar" | "house") => pages.filter((p) => p.nav === nav);
  return (
    <nav className="ja2-bar" aria-label="Main">
      <div className="ja2-main-keys">
        {group("bar").map((p) => (
          <Fragment key={p.path}>
            <PageLink page={p}>{p.title}</PageLink>
            {p.path === "/list" && (
              <button type="button" onClick={() => openAdd()}>
                Add
              </button>
            )}
          </Fragment>
        ))}
      </div>
      <div className="ja2-side-keys">
        {group("house").map((p) => (
          <PageLink key={p.path} page={p}>
            {p.title}
          </PageLink>
        ))}
        <span className="ja2-signed-in">
          <span className="sr-only">Signed in as </span>
          {me.name}
        </span>
      </div>
    </nav>
  );
}
