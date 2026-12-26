// A brief on the page: its text and its cards in the order Cody wrote them. A plain one is text
// alone, with its links under it.

import { Fragment } from "react";
import type { BriefBlock, Words } from "../../shared/briefBlocks.ts";
import type { BriefSource } from "../../shared/types.ts";
import { useSpacious } from "../components/PageFrame.tsx";
import { familyZone } from "../lib/connection.ts";
import "../today/today.css";
import "./read.css";
import { CardBox, Inside, type Mode, Sources } from "./Cards.tsx";
import { LiveInside } from "./Live.tsx";

/** React puts each piece on the page as text, so nothing the model wrote can be more. */
const Said = ({ words }: { words: Words }) =>
  words.map((w, n) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: a brief never changes
    <Fragment key={n}>{typeof w === "string" ? w : <strong>{w.b}</strong>}</Fragment>
  ));

function Block({ block, mode, date }: { block: BriefBlock; mode: Mode; date: string }) {
  switch (block.t) {
    case "h":
      return <h2>{block.text}</h2>;
    case "note":
      return <p className="muted brief-note">{block.text}</p>;
    case "p":
      return (
        <p className="brief">
          <Said words={block.words} />
        </p>
      );
    case "ul":
    case "ol": {
      const List = block.t;
      return (
        <List className="brief-points">
          {block.items.map((item, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a brief never changes
            <li key={n}>
              <Said words={item} />
            </li>
          ))}
        </List>
      );
    }
    case "card":
      return (
        <CardBox card={block.card} past={mode === "past"} date={date}>
          {mode === "live" ? (
            <LiveInside card={block.card} />
          ) : (
            <Inside card={block.card} zone={familyZone()} />
          )}
        </CardBox>
      );
  }
}

/** With fewer cards than this, two columns would be one and a hole. */
const TWO_COLUMNS = 3;

export function BriefText({
  brief,
  mode,
  date,
  narrow = false,
}: {
  brief: { body: string; blocks: BriefBlock[] | null; sources: BriefSource[] };
  mode: Mode;
  /** The day it was for. */
  date: string;
  /** It has less room than the page. */
  narrow?: boolean;
}) {
  const wide = useSpacious();
  if (brief.blocks === null) {
    return (
      <div className="brief-rich">
        <p className="brief">{brief.body}</p>
        <Sources sources={brief.sources} />
      </div>
    );
  }
  const cards = brief.blocks.filter((b) => b.t === "card").length;
  const columns = wide && !narrow && cards >= TWO_COLUMNS;
  return (
    <div className={`brief-rich today-own${columns ? " columns" : ""}`}>
      {brief.blocks.map((block, n) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a brief never changes
        <Block key={n} block={block} mode={mode} date={date} />
      ))}
    </div>
  );
}
