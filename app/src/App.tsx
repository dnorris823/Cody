import { useEffect } from "react";
import { matchPath, NavLink, type NavLinkProps, Route, Routes, useLocation } from "react-router";
import { ChatWidget } from "./components/ChatWidget.tsx";
import { Icon } from "./components/Icon.tsx";
import { PageBoundary } from "./components/PageBoundary.tsx";
import { Surprise } from "./components/Surprise.tsx";
import { Page } from "./components/ui.tsx";
import { WelcomeBack } from "./components/WelcomeBack.tsx";
import { startHealthPoll, useOnline } from "./lib/connection.ts";
import { clearOldReset } from "./lib/resetSession.ts";
import { SessionProvider, useSession } from "./lib/session.tsx";
import { type PageDef, pages } from "./pages/registry.tsx";
import { LookProvider } from "./themes/LookProvider.tsx";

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

/** A page's link in the bars. It stays lit on the details pages that name it as `parent`. */
function PageLink({ page, children }: { page: PageDef; children: NavLinkProps["children"] }) {
  const { pathname } = useLocation();
  const inside = pages.some((p) => p.parent === page.path && matchPath(p.path, pathname));
  return (
    <NavLink
      to={page.path}
      end={page.path === "/"}
      className={({ isActive }) => (isActive || inside ? "active" : undefined)}
    >
      {children}
    </NavLink>
  );
}

function Sidebar() {
  const { me } = useSession();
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
  const primary = pages.filter((p) => p.nav === "primary");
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

export function App() {
  useEffect(() => startHealthPoll(), []);
  // A reset nobody finished goes after a day, whichever page Cody opens on.
  useEffect(() => clearOldReset(), []);
  const location = useLocation();
  return (
    <LookProvider>
      <OfflineBanner />
      <SessionProvider>
        <div className="shell">
          <Sidebar />
          <main>
            <PageBoundary resetKey={location.pathname}>
              <Routes>
                {pages.map((p) => (
                  <Route key={p.path} path={p.path} element={<p.component />} />
                ))}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </PageBoundary>
          </main>
          <BottomBar />
        </div>
        <WelcomeBack />
        <Surprise />
        <ChatWidget />
      </SessionProvider>
    </LookProvider>
  );
}
