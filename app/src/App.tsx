import { useEffect } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import { ChatWidget } from "./components/ChatWidget.tsx";
import { Icon } from "./components/Icon.tsx";
import { PageBoundary } from "./components/PageBoundary.tsx";
import { PageLink } from "./components/PageLink.tsx";
import { Surprise } from "./components/Surprise.tsx";
import { Page } from "./components/ui.tsx";
import { WelcomeBack } from "./components/WelcomeBack.tsx";
import { startHealthPoll, useOnline } from "./lib/connection.ts";
import { resetStore } from "./lib/resetSession.ts";
import { SessionProvider, useSession } from "./lib/session.tsx";
import { tellStore } from "./lib/tellSession.ts";
import { usePages } from "./lib/usePages.ts";
import { pages } from "./pages/registry.tsx";
import { LookProvider, useLook } from "./themes/LookProvider.tsx";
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

function Sidebar() {
  const { me } = useSession();
  const pages = usePages();
  return (
    <nav className="sidebar" aria-label="Main">
      <div className="brand">
        <img src="/icon.svg" alt="" width={28} height={28} />
        Cody
      </div>
      {(["primary", "secondary"] as const).map((group) => (
        <ul key={group}>
          {pages
            .filter((p) => p.nav === group)
            .map((p) => (
              <li key={p.path}>
                <PageLink page={p}>
                  <Icon name={p.icon} />
                  {p.title}
                </PageLink>
              </li>
            ))}
        </ul>
      ))}
      <div className="signed-in">
        Signed in as <strong>{me.name}</strong>
      </div>
    </nav>
  );
}

function BottomBar() {
  const primary = usePages().filter((p) => p.nav === "primary");
  return (
    <nav className="bottombar" aria-label="Main">
      {primary.map((p) => (
        <PageLink key={p.path} page={p}>
          <Icon name={p.icon} />
          <span>{p.title}</span>
        </PageLink>
      ))}
      <NavLink to="/more">
        <Icon name="more" />
        <span>More</span>
      </NavLink>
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

/** The app's own frame: the sidebar on a desktop, the bottom bar on a phone. */
function StandardShell({ children }: ShellProps) {
  return (
    <div className="shell">
      <Sidebar />
      <main>{children}</main>
      <BottomBar />
    </div>
  );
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
          <Route path="*" element={<NotFound />} />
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
