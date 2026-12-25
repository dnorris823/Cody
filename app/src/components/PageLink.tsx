import { matchPath, NavLink, type NavLinkProps, useLocation } from "react-router";
import { type PageDef, pages } from "../pages/registry.tsx";

/** Whether the address is this page, or a details page that belongs under it. */
export function isHere(page: PageDef, pathname: string): boolean {
  const here = pages.find((p) => matchPath(p.path, pathname));
  return here !== undefined && (here === page || here.parent === page.path);
}

/** A page's link in the bar or the menu. It stays lit on every page that belongs under it. */
export function PageLink({
  page,
  onClick,
  children,
}: {
  page: PageDef;
  onClick?: (() => void) | undefined;
  children: NavLinkProps["children"];
}) {
  const { pathname } = useLocation();
  return (
    <NavLink
      to={page.path}
      end={page.path === "/"}
      className={isHere(page, pathname) ? "active" : undefined}
      onClick={onClick}
    >
      {children}
    </NavLink>
  );
}
