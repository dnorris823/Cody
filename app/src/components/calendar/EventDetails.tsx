// An event's details, opened from the Calendar page (issue 77).
//
// A bottom sheet on a phone and a dialog on a desktop, from one <dialog>.
// The open event lives in the URL as ?event=<key>, so the back button
// closes it and a reload opens it again.
//
// Google sends descriptions as HTML. The server turns them into plain text,
// and this component renders every field as text. Nothing here sets HTML.

import { createContext, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import type {
  CalendarEvent,
  CalendarEventDetails,
  CalendarEventResponse,
  EventPerson,
} from "../../../shared/types.ts";
import { api } from "../../lib/api.ts";
import { Icon } from "../Icon.tsx";

const PARAM = "event";

/** Opens an event's details. The Calendar page provides it to every view. */
export const OpenEventContext = createContext<((key: string) => void) | null>(null);

/** The calendar ID and event ID in an event's key. Event IDs never hold a slash. */
export function eventPath(key: string): string {
  const at = key.lastIndexOf("/");
  const calendarId = key.slice(0, at);
  const eventId = key.slice(at + 1);
  return `/calendar/events/${encodeURIComponent(calendarId)}/${encodeURIComponent(eventId)}`;
}

/** The open event's key, and functions to open and close it through the URL. */
export function useOpenEvent(): {
  openKey: string | null;
  open: (key: string) => void;
  close: () => void;
} {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  return {
    openKey: params.get(PARAM),
    open: (key) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(PARAM, key);
          return next;
        },
        { state: { openedEvent: true } },
      ),
    close: () => {
      // Opened from the page: step back, so the back button and close agree.
      // Opened from a link or a reload: there is nothing to step back to.
      if ((location.state as { openedEvent?: boolean } | null)?.openedEvent) {
        navigate(-1);
        return;
      }
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(PARAM);
          return next;
        },
        { replace: true },
      );
    },
  };
}

const BUSY_ONLY = "Busy. This calendar shares only free and busy times with Cody.";
const PRIVATE = "Private event. The owner hid the details.";

const RESPONSE: Record<NonNullable<EventPerson["response"]>, string> = {
  accepted: "Going",
  declined: "Not going",
  tentative: "Maybe",
  needsAction: "No reply yet",
};

const URL_PATTERN = /(https?:\/\/[^\s<>"')\]]+)/g;

/** Plain text with its web addresses as links. Every part renders as text. */
function Linked({ text }: { text: string }) {
  const parts: ReactNode[] = text.split(URL_PATTERN).map((part, i) => {
    if (i % 2 === 0) return part;
    let safe: string | null = null;
    try {
      const url = new URL(part);
      if (url.protocol === "https:" || url.protocol === "http:") safe = url.href;
    } catch {
      // Not a real address. Leave it as text.
    }
    return safe ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
      <a key={i} href={safe} target="_blank" rel="noreferrer">
        {part}
      </a>
    ) : (
      part
    );
  });
  return <>{parts}</>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail-field">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The body of the details, after the header. Exported for tests. */
export function EventBody({ event }: { event: CalendarEventDetails }) {
  const hidden = event.busyOnly ? BUSY_ONLY : event.private ? PRIVATE : null;
  return (
    <>
      {hidden && <p className="detail-hidden">{hidden}</p>}
      <dl className="detail-fields">
        <Field label="Shows as">{event.free ? "Free" : "Busy"}</Field>
        {event.recurrence && <Field label="Repeats">{event.recurrence}</Field>}
        {event.location && (
          <Field label="Where">
            {event.mapsUrl ? (
              <a href={event.mapsUrl} target="_blank" rel="noreferrer">
                {event.location}
              </a>
            ) : (
              event.location
            )}
          </Field>
        )}
        {event.organizer && <Field label="Organizer">{event.organizer.name}</Field>}
        {event.attendees.length > 0 && (
          <Field label="Guests">
            <ul className="detail-people">
              {event.attendees.map((p) => (
                <li key={p.name} className="detail-person">
                  <span>{p.name}</span>
                  {p.response && <span className="muted">{RESPONSE[p.response]}</span>}
                </li>
              ))}
            </ul>
          </Field>
        )}
        {event.description && (
          <Field label="Notes">
            <p className="detail-description">
              <Linked text={event.description} />
            </p>
          </Field>
        )}
      </dl>
      {(event.videoUrl || event.googleUrl) && (
        <div className="button-row">
          {event.videoUrl && (
            <a
              className="primary button-link"
              href={event.videoUrl}
              target="_blank"
              rel="noreferrer"
            >
              Join
            </a>
          )}
          {event.googleUrl && (
            <a
              className="ghost button-link"
              href={event.googleUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open in Google Calendar
            </a>
          )}
        </div>
      )}
    </>
  );
}

function problem(answer: Exclude<CalendarEventResponse, { status: "ok" }>): string {
  switch (answer.status) {
    case "not-found":
      return "Cody can't find this event. It may have been deleted or moved.";
    case "unavailable":
      return "Cody couldn't reach Google just now. Try again in a few minutes.";
    default:
      return "Cody isn't connected to Google. The Calendar page says how to fix it.";
  }
}

export function EventDetails({
  eventKey,
  preview,
  onClose,
}: {
  eventKey: string;
  /** The event from the list, so the header shows before Google answers. */
  preview?: CalendarEvent | undefined;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [answer, setAnswer] = useState<CalendarEventResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // True while React removes the dialog, so its own close() isn't a request.
  const unmounting = useRef(false);

  useEffect(() => {
    const el = dialog.current;
    unmounting.current = false;
    if (el && !el.open) el.showModal();
    return () => {
      unmounting.current = true;
      el?.close();
    };
  }, []);

  useEffect(() => {
    let live = true;
    setAnswer(null);
    setError(null);
    api<CalendarEventResponse>(eventPath(eventKey))
      .then((a) => live && setAnswer(a))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [eventKey]);

  const event = answer?.status === "ok" ? answer.event : null;
  const title = event?.title ?? preview?.title ?? "Event";
  const when = event?.when ?? preview?.time ?? "";
  const calendar = event?.calendar ?? preview?.calendar;
  const color = event?.color ?? preview?.color;
  // A free/busy calendar may refuse a single-event request. The list already
  // knows the event is hidden, so say that instead of an error.
  const hiddenFromList = preview?.busyOnly ? BUSY_ONLY : preview?.private ? PRIVATE : null;

  // A tap on the backdrop lands on the dialog itself, outside its content.
  const onBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the dialog through onCancel
    <dialog
      ref={dialog}
      className="event-sheet"
      aria-labelledby="event-sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A browser may close the dialog without a cancel event, for example on
      // a second quick Escape, so follow its close event too. That event comes
      // late. Skip it if the dialog opened again, as in React's dev remount.
      onClose={(e) => {
        if (!unmounting.current && !e.currentTarget.open) onClose();
      }}
      onClick={onBackdrop}
    >
      <div className="event-sheet-body">
        <header className="event-sheet-head">
          <div>
            <h2 id="event-sheet-title">{title}</h2>
            <p className="muted">{when}</p>
            {calendar && (
              <p className="event-calendar">
                <span className="swatch" style={{ background: color }} aria-hidden="true" />
                {calendar}
              </p>
            )}
          </div>
          <button
            type="button"
            className="ghost icon-button sheet-close"
            onClick={onClose}
            aria-label="Close details"
          >
            <Icon name="close" />
          </button>
        </header>
        {event && <EventBody event={event} />}
        {!event && hiddenFromList && (answer || error) && (
          <p className="detail-hidden">{hiddenFromList}</p>
        )}
        {!event && !hiddenFromList && answer && answer.status !== "ok" && (
          <p className="error">{problem(answer)}</p>
        )}
        {!event && !hiddenFromList && error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!answer && !error && <p className="muted">Loading details…</p>}
      </div>
    </dialog>
  );
}
