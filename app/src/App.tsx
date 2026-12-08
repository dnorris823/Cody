import { useEffect } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router";
import { ChatWidget } from "./components/ChatWidget.tsx";
import { Icon } from "./components/Icon.tsx";
import { PageBoundary } from "./components/PageBoundary.tsx";
import { Surprise } from "./components/Surprise.tsx";
import { Page } from "./components/ui.tsx";
import { WelcomeBack } from "./components/WelcomeBack.tsx";
import { startHealthPoll, useOnline } from "./lib/connection.ts";
import { SessionProvider, useSession } from "./lib/session.tsx";
import { pages } from "./pages/registry.tsx";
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
                <NavLink to={p.path} end={p.path === "/"}>
                  <Icon name={p.icon} />
                  {p.title}
                </NavLink>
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
        <NavLink key={p.path} to={p.path} end={p.path === "/"}>
          <Icon name={p.icon} />
          <span>{p.title}</span>
        </NavLink>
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
