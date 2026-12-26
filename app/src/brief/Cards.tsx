// The cards in a brief as they were when Cody wrote it. An older brief and a sample have only
// these, so nothing on them can be tapped. Live.tsx has the ones for today.

import type { ReactNode } from "react";
import {
  type BriefCard,
  type CardChore,
  type CardPlan,
  type CardTopic,
  cardTitle,
  choreWords,
  longDate,
} from "../../shared/briefBlocks.ts";
import type { BriefSource } from "../../shared/types.ts";
import { CREDITS } from "../../shared/weather.ts";
import { Icon, type IconName } from "../components/Icon.tsx";
import { Card } from "../components/ui.tsx";
import { shortParts } from "../today/words.ts";
import { Countdown, DayTimeline, WeatherHours, WeekGlance } from "./visuals.tsx";

/** "past" is a brief that is over. "still" is one about today that only shows, as a sample does. */
export type Mode = "live" | "past" | "still";

const ICONS: Record<BriefCard["is"], IconName> = {
  events: "calendar",
  chores: "chores",
  soon: "history",
  waiting: "list",
  dinner: "meals",
  weather: "weather",
  offers: "plan",
  tomorrow: "calendar",
  groceries: "groceries",
  plans: "plan",
  done: "checklist",
  back: "checklist",
  topics: "search",
  ideas: "today",
  fun: "brief",
};

/** A card's frame. One from another day has that day on it. */
export function CardBox({
  card,
  past,
  date,
  children,
}: {
  card: BriefCard;
  past: boolean;
  /** The day the brief was for. */
  date: string;
  children: ReactNode;
}) {
  const { weekday, date: day } = shortParts(date);
  return (
    <div className="brief-card" data-card={card.is}>
      <Card
        title={
          <>
            <Icon name={ICONS[card.is]} size={18} />
            {cardTitle(card, past)}
          </>
        }
        aside={
          past && (
            <small className="muted">
              {weekday} {day}
            </small>
          )
        }
      >
        {children}
      </Card>
    </div>
  );
}

export const Lines = ({ lines }: { lines: string[] }) => (
  <ul className="brief-list">
    {lines.map((line) => (
      <li key={line}>{line}</li>
    ))}
  </ul>
);

export function Chores({
  chores,
  name,
}: {
  chores: CardChore[];
  name?: (c: CardChore) => ReactNode;
}) {
  return (
    <ul className="brief-list">
      {chores.map((c) => (
        <li key={c.id}>
          {name ? (
            <>
              {name(c)} {c.note && <small>{c.note}</small>}
            </>
          ) : (
            choreWords(c)
          )}
        </li>
      ))}
    </ul>
  );
}

/** Links from a search. They are the only ones in a brief that lead out of Cody. */
export function Sources({ sources }: { sources: BriefSource[] }) {
  if (sources.length === 0) return null;
  return (
    <ul className="brief-sources" aria-label="Where this comes from">
      {sources.map(({ title, url }) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noopener noreferrer">
            {title}
          </a>
        </li>
      ))}
    </ul>
  );
}

const Topics = ({ topics }: { topics: CardTopic[] }) => (
  <div className="brief-looked">
    {topics.map(({ topic, text, sources }) => (
      <section key={topic ?? ""}>
        {topic && <h3>{topic}</h3>}
        <p className="brief-said">{text}</p>
        <Sources sources={sources} />
      </section>
    ))}
  </div>
);

/** Open-Meteo asks for this wherever its weather is. */
export const Credit = () => (
  <p className="brief-credit">
    <a href={CREDITS.weather.url} target="_blank" rel="noreferrer">
      {CREDITS.weather.text}
    </a>
  </p>
);

const titleOf = (p: CardPlan) => p.title;

/** What is in a card, as it was then. */
export function Inside({ card, zone }: { card: BriefCard; zone: string | undefined }): ReactNode {
  switch (card.is) {
    case "events": {
      const { days } = card;
      if (days === null) return <p className="muted">The calendar couldn't be read.</p>;
      const [first] = days;
      if (card.kind === "weekly") return <WeekGlance days={days} zone={zone} today={null} />;
      return first && <DayTimeline day={first} zone={zone} />;
    }
    case "chores":
    case "soon":
    case "waiting":
      return <Chores chores={card.chores} />;
    case "dinner":
      return (
        <p>
          <b>{card.name ?? "Nothing planned"}</b> {card.facts && <small>{card.facts}</small>}
        </p>
      );
    case "weather":
      return (
        <>
          <p>{card.said}</p>
          <WeatherHours hours={card.hours} zone={card.zone} />
          <Credit />
        </>
      );
    case "offers":
      return <p>{card.text}</p>;
    case "tomorrow":
      return (
        <>
          {card.events === null ? (
            <p className="muted">The calendar couldn't be read.</p>
          ) : (
            card.events.length > 0 && (
              <DayTimeline day={{ date: card.date, events: card.events }} zone={zone} />
            )
          )}
          {card.chores.length > 0 && <Chores chores={card.chores} />}
        </>
      );
    case "groceries":
      return card.items.length > 0 ? (
        <p>{card.items.join(", ")}</p>
      ) : (
        <p className="muted">Nothing to buy.</p>
      );
    case "plans":
      return <Countdown plans={card.plans} today={card.date} title={titleOf} />;
    case "done":
      return <Lines lines={card.titles} />;
    case "back":
      return (
        <div className="brief-back">
          {card.days.map((d) => (
            <section key={d.date}>
              {card.kind === "weekly" && <h3>{longDate(d.date)}</h3>}
              {d.done.length > 0 && <Lines lines={d.done} />}
              {d.dinner && (
                <p>
                  <small>Planned for dinner:</small> {d.dinner}
                </p>
              )}
            </section>
          ))}
        </div>
      );
    case "topics":
      return <Topics topics={card.topics} />;
    case "ideas":
      return <Lines lines={card.ideas} />;
    case "fun":
      return (
        <>
          <p className="brief-said">{card.text}</p>
          <Sources sources={card.sources} />
          {(card.kind === "fact" || card.kind === "word") && (
            <p className="brief-credit muted">Cody wrote this from memory, and it can be wrong.</p>
          )}
        </>
      );
  }
}
