import { type ReactNode, useEffect, useRef } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { ChatWidget } from "./components/ChatWidget.tsx";
import { Feedback } from "./components/Feedback.tsx";
import { Icon } from "./components/Icon.tsx";
import { MenuButton, SideMenu, SkipLink } from "./components/Menu.tsx";
import { PageBoundary } from "./components/PageBoundary.tsx";
import { PageLink } from "./components/PageLink.tsx";
import { Surprise } from "./components/Surprise.tsx";
import { Page } from "./components/ui.tsx";
import { WelcomeBack } from "./components/WelcomeBack.tsx";
import { openAdd } from "./lib/addBox.ts";
import { startHealthPoll, useOnline } from "./lib/connection.ts";
import { startDevicePlace } from "./lib/devicePlace.ts";
import { startGrocerySync, useKnownGroceries } from "./lib/groceries.ts";
import { resetStore } from "./lib/resetSession.ts";
import { SessionProvider } from "./lib/session.tsx";
import { tellStore } from "./lib/tellSession.ts";
import { usePages } from "./lib/usePages.ts";
import { isOldBriefAddress, movedAddress, pages } from "./pages/registry.tsx";
import { LookProvider } from "./themes/LookProvider.tsx";
import { useWide } from "./themes/look.ts";
import { AddBox } from "./today/AddBox.tsx";

function OfflineBanner() {
  const online = useOnline();
  const { waiting } = useKnownGroceries();
  const { pathname } = useLocation();
  if (online) return null;
  return (
    <div className="offline" role="status">
      <Icon name="offline" size={18} />
      {pathname === "/groceries" ? (
        "Cody isn't reachable. This list works anyway."
      ) : (
        <span>
          Cody isn't reachable. Changes won't save until it's back, but{" "}
          <Link to="/groceries">the grocery list</Link>{" "}
          {waiting > 0 ? "works and keeps yours." : "still works."}
        </span>
      )}
    </div>
  );
}

/** The bar on a phone. The chat button sits in the last column. */
function BottomBar() {
  return (
    <nav className="bottombar" aria-label="Main">
      {usePages()
        .filter((p) => p.nav === "bar")
        .map((p) => (
          <PageLink key={p.path} page={p}>
            <Icon name={p.icon} />
            <span>{p.title}</span>
          </PageLink>
        ))}
      <button type="button" onClick={() => openAdd()}>
        <Icon name="plus" />
        <span>Add</span>
      </button>
      <MenuButton />
    </nav>
  );
}

function NotFound() {
  return (
    <Page title="Not here">
      <p>That page doesn't exist.</p>
    </Page>
  );
}

/** The frame: the menu down the left on a computer, and a bar at the foot of a phone. */
function Shell({ children }: { children: ReactNode }) {
  const wide = useWide();
  const main = useRef<HTMLElement>(null);
  return (
    <div className="shell">
      {wide && <SkipLink to={main} />}
      {wide && <SideMenu />}
      <main ref={main} tabIndex={-1}>
        {children}
      </main>
      {!wide && <BottomBar />}
    </div>
  );
}

/** An address from before goes to its new one. Any other gets a page that says so. */
function Elsewhere() {
  const { pathname, search, hash } = useLocation();
  const to = movedAddress(pathname, search, hash);
  return to === null ? <NotFound /> : <Navigate to={to} replace />;
}

/** The page for the address, in the app's frame. */
export function Screen() {
  const { pathname, search, hash } = useLocation();
  const mine = usePages();
  if (isOldBriefAddress(pathname, search)) return <Navigate to="/brief" replace />;
  return (
    <Shell>
      <PageBoundary resetKey={pathname}>
        <Routes>
          {pages.map((p) => {
            const part = p.path === pathname && movedAddress(pathname, "", hash) !== null;
            if (!mine.includes(p)) {
              return <Route key={p.path} path={p.path} element={<Navigate to="/" replace />} />;
            }
            // A part of this page that has a page of its own now.
            if (part) return <Route key={p.path} path={p.path} element={<Elsewhere />} />;
            return <Route key={p.path} path={p.path} element={<p.component />} />;
          })}
          <Route path="*" element={<Elsewhere />} />
        </Routes>
      </PageBoundary>
    </Shell>
  );
}

export function App() {
  useEffect(() => startHealthPoll(), []);
  useEffect(() => startDevicePlace(), []);
  useEffect(() => startGrocerySync(), []);
  // What people said in a talk nobody finished goes after a day, whichever page Cody
  // opens on. Reading one that is too old deletes it.
  useEffect(() => {
    for (const store of [resetStore, tellStore]) store.read(0);
  }, []);
  return (
    <LookProvider>
      <OfflineBanner />
      <SessionProvider>
        <Screen />
        <WelcomeBack />
        <Surprise />
        <ChatWidget />
        <Feedback />
        <AddBox />
      </SessionProvider>
    </LookProvider>
  );
}
