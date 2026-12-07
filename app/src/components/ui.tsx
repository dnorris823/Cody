import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { User } from "../../shared/types.ts";
import { Icon } from "./Icon.tsx";

/** The frame every page sits in: a title, optional actions, then content. */
export function Page({
  title,
  intro,
  actions,
  children,
}: {
  title: string;
  intro?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          {intro && <p className="intro">{intro}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </header>
      {children}
    </div>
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

const USES_CODY = "(uses Cody)";

/** "Send" becomes "Send (uses Cody)". Text that already says so stays as it is. */
export function usesCody(text: string): string {
  const trimmed = text.trim();
  return trimmed.endsWith(USES_CODY) ? trimmed : `${trimmed} ${USES_CODY}`;
}

/**
 * A button that runs Cody, so each tap costs money (issue 136). It takes every
 * prop a plain button takes except `aria-label`, plus `label`: what the
 * button does, in words.
 * The spark and the tint mark it, and its name and tooltip end in "(uses
 * Cody)". Every new action that runs the agent uses this. Free actions next to
 * it stay plain buttons.
 */
export function CodyButton({
  label,
  title,
  className,
  children,
  ...button
}: Omit<ComponentPropsWithoutRef<"button">, "aria-label"> & { label: string }) {
  return (
    <button
      type="button"
      {...button}
      className={className ? `${className} cody` : "cody"}
      aria-label={usesCody(label)}
      title={usesCody(title ?? label)}
    >
      <Icon name="spark" size={16} className="spark" />
      {children ?? label}
    </button>
  );
}

/** The one line that explains the spark, where people first meet it. */
export function CodyLegend() {
  return (
    <p className="cody-legend">
      <Icon name="spark" size={14} className="spark" />
      Buttons with the spark ask Cody, and each one costs a few cents.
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
