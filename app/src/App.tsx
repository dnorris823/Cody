import { type ReactNode, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { ChatWidget } from "./components/ChatWidget.tsx";
import { Icon } from "./components/Icon.tsx";
import { PageBoundary } from "./components/PageBoundary.tsx";
import { PageLink } from "./components/PageLink.tsx";
import { Surprise } from "./components/Surprise.tsx";
import { Page } from "./components/ui.tsx";
import { WelcomeBack } from "./components/WelcomeBack.tsx";
import { openAdd } from "./lib/addBox.ts";
import { startHealthPoll, useOnline } from "./lib/connection.ts";
import { resetStore } from "./lib/resetSession.ts";
import { SessionProvider } from "./lib/session.tsx";
import { tellStore } from "./lib/tellSession.ts";
import { usePages } from "./lib/usePages.ts";
import { movedAddress, pages } from "./pages/registry.tsx";
import { LookProvider, useLook } from "./themes/LookProvider.tsx";
import { useWide } from "./themes/look.ts";
import type { ShellProps } from "./themes/parts.ts";
import { AddBox } from "./today/AddBox.tsx";

function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="offline" role="status">
      <Icon name="offline" size={18} />
      Cody isn't reachable. Changes won't save until it's back.
    </div>
  );
}

/** The bar on a computer: the pages, a wide Add button, and room for Cody at the end. */
function TopBar() {
  return (
    <nav className="topbar" aria-label="Main">
      <span className="brand">Cody</span>
      <BarLinks />
      <button type="button" className="topbar-add" onClick={() => openAdd()}>
        <Icon name="plus" size={20} />
        <span>Add anything: buy wipes by Friday for Sam</span>
      </button>
    </nav>
  );
}

/** The bar on a phone. The chat button sits in the last column. */
function BottomBar() {
  return (
    <nav className="bottombar" aria-label="Main">
      <BarLinks
        add={
          <button type="button" onClick={() => openAdd()}>
            <Icon name="plus" />
            <span>Add</span>
          </button>
        }
      />
    </nav>
  );
}

function BarLinks({ add }: { add?: ReactNode }) {
  const [today, list, ...rest] = usePages()
    .filter((p) => p.nav === "bar")
    .map((p) => (
      <PageLink key={p.path} page={p}>
        <Icon name={p.icon} />
        <span>{p.title}</span>
      </PageLink>
    ));
  return (
    <>
      {today}
      {list}
      {add}
      {rest}
    </>
  );
}

function NotFound() {
  return (
    <Page title="Not here">
      <p>That page doesn't exist.</p>
    </Page>
  );
}

/** The app's own frame: a bar at the top on a computer, and at the bottom on a phone. */
function StandardShell({ children }: ShellProps) {
  const wide = useWide();
  return (
    <div className="shell">
      {wide && <TopBar />}
      <main>{children}</main>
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

/** The page for the address, in the app's frame or the theme's own. */
export function Screen() {
  const { parts } = useLook();
  const { pathname } = useLocation();
  const mine = usePages();
  // A theme with its own layout is still loading. The page keeps the theme's
  // background, which beats a flash of another layout.
  if (!parts) return null;
  const Shell = parts.Shell ?? StandardShell;
  return (
    <Shell>
      <PageBoundary resetKey={pathname}>
        <Routes>
          {pages.map((p) => {
            if (!mine.includes(p)) {
              return <Route key={p.path} path={p.path} element={<Navigate to="/" replace />} />;
            }
            const Content = parts.pages?.[p.path] ?? p.component;
            return <Route key={p.path} path={p.path} element={<Content />} />;
          })}
          {/* A page only this theme has. */}
          {Object.entries(parts.pages ?? {}).map(([path, Own]) =>
            Own && !pages.some((p) => p.path === path) ? (
              <Route key={path} path={path} element={<Own />} />
            ) : null,
          )}
          <Route path="*" element={<Elsewhere />} />
        </Routes>
      </PageBoundary>
    </Shell>
  );
}

export function App() {
  useEffect(() => startHealthPoll(), []);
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
        <AddBox />
      </SessionProvider>
    </LookProvider>
  );
}
