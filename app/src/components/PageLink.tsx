import { matchPath, NavLink, type NavLinkProps, useLocation } from "react-router";
import { type PageDef, pages } from "../pages/registry.tsx";

/** A page's link in the bars. It stays lit on the details pages that name it as `parent`. */
export function PageLink({
  page,
  children,
}: {
  page: PageDef;
  children: NavLinkProps["children"];
}) {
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
