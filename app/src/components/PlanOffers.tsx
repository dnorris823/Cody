// Events Cody offers to help get ready for (issue 206): the card on Summary, and
// the note on a plan's page when its event moved on the calendar.

import { useState } from "react";
import { useNavigate } from "react-router";
import { howSoon } from "../../shared/offers.ts";
import { planDates } from "../../shared/plans.ts";
import type { Plan, PlanDraft, PlanOffer } from "../../shared/types.ts";
import { api, send } from "../lib/api.ts";
import { type PlanReview, startReview } from "../lib/planReview.ts";
import { todayHere } from "../lib/points.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { PlanReviewForm } from "./PlanDraft.tsx";
import { planLink } from "./Plans.tsx";
import { Sheet } from "./Sheet.tsx";
import { Card, CodyButton, CodyLegend, ErrorNote } from "./ui.tsx";

/** The list for one offer, from the tap on its button until it is saved or thrown away. */
interface OfferList {
  offer: PlanOffer;
  /** Null while Cody writes it, and after a try that failed. */
  review: PlanReview | null;
  error: string | null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The card, two events at most. Nothing at all when Cody has nothing to offer.
 * It holds the lists, so closing the sheet loses nothing while the page is open.
 * The offer itself stays until a plan is saved or the person says no.
 * With `lines`, each offer is one line of the first page and there is no card.
 */
export function PlanOffers({ lines = false }: { lines?: boolean }) {
  const { data } = useLoad(() => api<PlanOffer[]>("/plans/offers"));
  const navigate = useNavigate();
  const [lists, setLists] = useState<Record<number, OfferList>>({});
  const [openId, setOpenId] = useState<number | null>(null);
  const open = openId === null ? undefined : lists[openId];

  const change = (id: number, patch: (list: OfferList) => OfferList) =>
    setLists((all) => (all[id] ? { ...all, [id]: patch(all[id]) } : all));

  async function write(offer: PlanOffer) {
    setLists((all) => ({ ...all, [offer.id]: { offer, review: null, error: null } }));
    try {
      const draft = await send<PlanDraft>("POST", `/plans/offers/${offer.id}/draft`);
      change(offer.id, (list) => ({ ...list, review: startReview(draft, true) }));
    } catch (e) {
      change(offer.id, (list) => ({ ...list, error: message(e) }));
    }
  }

  function look(offer: PlanOffer) {
    setOpenId(offer.id);
    if (lists[offer.id]) return;
    if (offer.draft === null) {
      void write(offer);
      return;
    }
    const review = startReview(offer.draft, true);
    setLists((all) => ({ ...all, [offer.id]: { offer, review, error: null } }));
  }

  function drop(id: number) {
    setLists(({ [id]: _gone, ...rest }) => rest);
    setOpenId(null);
  }

  const Row = lines ? OfferLine : OfferRow;
  const rows = data?.map((offer) => (
    <Row
      key={offer.id}
      offer={offer}
      started={lists[offer.id] !== undefined}
      onLook={() => look(offer)}
    />
  ));
  return (
    <>
      {rows && rows.length > 0 && (
        <>
          {lines ? (
            rows
          ) : (
            <Card title="Coming up">
              <ul className="rows">{rows}</ul>
            </Card>
          )}
        </>
      )}
      {open && (
        <Sheet title="New plan" onClose={() => setOpenId(null)}>
          {open.review ? (
            <PlanReviewForm
              review={open.review}
              setReview={(patch) =>
                change(open.offer.id, (list) => ({
                  ...list,
                  review: list.review && patch(list.review),
                }))
              }
              offer={{ id: open.offer.id, eventOn: open.offer.eventOn }}
              onSaved={(plan) => {
                drop(open.offer.id);
                navigate(planLink(plan.id));
              }}
              onDiscard={() => drop(open.offer.id)}
            />
          ) : (
            <WritingList
              list={open}
              onRetry={() => void write(open.offer)}
              onEmpty={() =>
                change(open.offer.id, (list) => ({ ...list, review: emptyReview(list.offer) }))
              }
            />
          )}
        </Sheet>
      )}
    </>
  );
}

/** The event with no tasks, for someone who would rather write them. */
function emptyReview({ title, kind, eventOn, endsOn }: PlanOffer): PlanReview {
  return startReview(
    { title, kind, eventOn, endsOn, note: null, templateId: null, tasks: [] },
    false,
  );
}

interface OfferProps {
  offer: PlanOffer;
  /** Its list is written, or on its way, so opening it costs nothing more. */
  started: boolean;
  onLook: () => void;
}

/** The offer in one line, with a yes and a no. */
function OfferLine({ offer, started, onLook }: OfferProps) {
  const { error, busy, submit } = useSubmit();
  const written = offer.draft !== null || started;
  return (
    <div className="today-line">
      <span>
        <b>{offer.title}</b> is {howSoon(todayHere(), offer.eventOn)}.{" "}
        {written ? "Cody wrote a list to get ready." : "Shall Cody list what to do before it?"}
        {error && <span className="error small"> {error}</span>}
      </span>
      {written ? (
        <button
          type="button"
          className="today-link"
          aria-label={`Look at the list for ${offer.title}`}
          onClick={onLook}
        >
          Look
        </button>
      ) : (
        <CodyButton kind="small" label={`Yes, make a plan for ${offer.title}`} onClick={onLook}>
          Yes
        </CodyButton>
      )}
      <button
        type="button"
        className="today-link"
        disabled={busy}
        aria-label={`No plan for ${offer.title}`}
        onClick={() => submit(() => send("POST", `/plans/offers/${offer.id}/hide`))}
      >
        No
      </button>
    </div>
  );
}

function OfferRow({ offer, started, onLook }: OfferProps) {
  const { error, busy, submit } = useSubmit();
  const ready = offer.draft !== null;
  const when = howSoon(todayHere(), offer.eventOn);
  return (
    <li className="handoff">
      <div className="handoff-main">
        <span className="handoff-title">
          {offer.title} is {when}.
        </span>
        <span>
          {ready ? "Cody wrote a list to get ready. Have a look." : "Want a list to get ready?"}
        </span>
        {error && <span className="error small">{error}</span>}
      </div>
      <div className="handoff-actions">
        {ready || started ? (
          <button
            type="button"
            className="pill on"
            aria-label={`Look at the list for ${offer.title}`}
            onClick={onLook}
          >
            Look at the list
          </button>
        ) : (
          <CodyButton kind="small" label={`Make a plan for ${offer.title}`} onClick={onLook}>
            Make a plan
          </CodyButton>
        )}
        <button
          type="button"
          className="pill"
          disabled={busy}
          aria-label={`Not this one: ${offer.title}`}
          onClick={() => submit(() => send("POST", `/plans/offers/${offer.id}/hide`))}
        >
          Not this one
        </button>
      </div>
    </li>
  );
}

/** Before the list is there: Cody writing it, or what went wrong and two ways on. */
function WritingList({
  list: { offer, error },
  onRetry,
  onEmpty,
}: {
  list: OfferList;
  onRetry: () => void;
  onEmpty: () => void;
}) {
  return (
    <div className="form">
      <div className="draft-head">
        <div>
          <strong>{offer.title}</strong>
          <span className="muted small">{planDates(offer)}</span>
        </div>
      </div>
      {error === null ? (
        <p role="status">
          Cody is writing the list. This takes about 15 seconds. You can close this and come back.
        </p>
      ) : (
        <>
          <ErrorNote error={error} />
          <div className="button-row">
            <CodyButton label="Try again" onClick={onRetry}>
              Try again
            </CodyButton>
            <button type="button" className="ghost" onClick={onEmpty}>
              Make an empty plan
            </button>
          </div>
          <CodyLegend />
        </>
      )}
    </div>
  );
}

/** On a plan's page: the calendar has its event on another day now. Nothing until then. */
export function MovedEvent({ plan }: { plan: Plan }) {
  const { data } = useLoad(() => api<{ eventOn: string | null }>(`/plans/${plan.id}/moved`), {
    key: String(plan.id),
  });
  const { error, busy, submit } = useSubmit();
  const eventOn = data?.eventOn;
  if (!eventOn) return null;
  const day = planDates({ eventOn, endsOn: eventOn });
  const answer = (move: boolean) =>
    submit(() => send("POST", `/plans/${plan.id}/moved`, { eventOn, move }));
  return (
    <Card title="The date moved">
      <p>
        The calendar now has this on {day}. Move the plan too? Every unfinished task that counts
        from the event moves with it.
      </p>
      <div className="button-row">
        <button type="button" className="primary" disabled={busy} onClick={() => answer(true)}>
          Move the plan
        </button>
        <button type="button" className="ghost" disabled={busy} onClick={() => answer(false)}>
          Leave it
        </button>
      </div>
      <ErrorNote error={error} />
    </Card>
  );
}
