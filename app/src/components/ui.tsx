import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { HistoryEntry, User } from "../../shared/types.ts";
import { useSession } from "../lib/session.tsx";
import type { Rename } from "./EditableTitle.tsx";
import { Icon } from "./Icon.tsx";
import { PageBox, PageHead } from "./PageFrame.tsx";

/** The frame most pages sit in: a title, optional actions, then content. */
export function Page({
  children,
  ...head
}: {
  title: string;
  /** For a page about one thing with a name: where a new name is saved. */
  rename?: Rename | undefined;
  intro?: ReactNode;
  actions?: ReactNode;
  /** A link above the title, back to the list a details page came from. */
  back?: { to: string; label: string };
  children: ReactNode;
}) {
  return (
    <PageBox>
      <PageHead {...head} />
      <div className="page-body">{children}</div>
    </PageBox>
  );
}

export function Card({
  title,
  aside,
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card">
      {(title || aside) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Person({ user, size = "md" }: { user: User | undefined; size?: "sm" | "md" }) {
  if (!user) return <span className="person muted">Nobody</span>;
  return (
    <span className={`person ${size}`}>
      <span className="dot" style={{ background: user.color }} aria-hidden="true">
        {user.name.slice(0, 1)}
      </span>
      {user.name}
    </span>
  );
}

/** Who made a change in the history. Cody's daily work on its own has no person. */
export function ChangedBy({ entry }: { entry: Pick<HistoryEntry, "via" | "actorId"> }) {
  const { userById } = useSession();
  const nobody =
    entry.via === "system" ? "Setup" : entry.via === "cody" && !entry.actorId ? "Cody" : null;
  if (nobody) return <span className="person sm muted">{nobody}</span>;
  return <Person user={userById(entry.actorId)} size="sm" />;
}

/** What the spark means, said once where people first meet it. */
export const CODY_LEGEND = "Buttons with the spark ask Cody, and each one costs a few cents.";

/**
 * A button that runs Cody, which calls the Anthropic API and costs money.
 * Every such action uses this, so the spark and the tint always mean "this
 * tap costs money". Free actions next to it stay plain buttons.
 */
export function CodyButton({
  label,
  kind = "primary",
  className,
  children,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title"> & {
  /** The accessible name before "(uses Cody)". Start it with any visible text. */
  label: string;
  kind?: "primary" | "small";
  children?: ReactNode;
}) {
  const name = `${label} (uses Cody)`;
  return (
    <button
      type="button"
      {...rest}
      className={["cody-button", kind, className].filter(Boolean).join(" ")}
      aria-label={name}
      title={name}
    >
      <Icon name="spark" size={kind === "small" ? 15 : 18} />
      {children}
    </button>
  );
}

export function CodyLegend() {
  return (
    <p className="cody-legend">
      <span className="cody-mark">
        <Icon name="spark" size={14} />
      </span>
      {CODY_LEGEND}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="error" role="alert">
      {error}
    </p>
  );
}

export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
