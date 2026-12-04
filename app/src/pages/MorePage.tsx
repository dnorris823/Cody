import { Link } from "react-router";
import { Icon } from "../components/Icon.tsx";
import { Card, Page } from "../components/ui.tsx";
import { pages } from "./registry.tsx";

/** On phones the bottom bar holds the primary pages. Everything else is here. */
export function MorePage() {
  return (
    <Page title="More">
      <Card>
        <ul className="menu">
          {pages
            .filter((p) => p.nav === "secondary")
            .map((p) => (
              <li key={p.path}>
                <Link to={p.path}>
                  <Icon name={p.icon} />
                  <span>
                    <strong>{p.title}</strong>
                    <span className="muted small">{p.description}</span>
                  </span>
                </Link>
              </li>
            ))}
        </ul>
      </Card>
    </Page>
  );
}
