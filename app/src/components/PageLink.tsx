import { matchPath, NavLink, type NavLinkProps, useLocation } from "react-router";
import { type PageDef, pages } from "../pages/registry.tsx";

/** A page's link in the bar. It stays lit on every page that belongs under it. */
export function PageLink({
  page,
  children,
}: {
  page: PageDef;
  children: NavLinkProps["children"];
}) {
  const { pathname } = useLocation();
  const here = pages.find((p) => matchPath(p.path, pathname));
  const inside =
    here !== undefined && here.nav !== "bar" && (here.parent ?? "/house") === page.path;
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
