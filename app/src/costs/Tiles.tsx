// The numbers at the top of "What Cody costs".

import type { ReactNode } from "react";
import {
  type CostRange,
  type CostReport,
  countRuns,
  formatUsd,
  isMonth,
  LIMIT_MARKS,
  monthName,
  monthOf,
  PACE_DAYS,
  type Pace,
  paceOf,
  wholeUsd,
} from "../../shared/costs.ts";
import { Meter } from "../components/charts/Meter.tsx";

function Tile({
  name,
  label,
  value,
  children,
}: {
  name: string;
  label: string;
  value: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className={`card cost-tile ${name}`} aria-label={label}>
      {/* No heading: a theme makes a sign of those, and four signs in a row are too many. */}
      <span className="cost-label">{label}</span>
      <strong className="cost-value">{value}</strong>
      {children}
    </section>
  );
}

/** "31% of the $40 limit", or how far past it the month is. */
function limitWords(costUsd: number, limitUsd: number): ReactNode {
  const limit = `the ${wholeUsd(limitUsd)} limit`;
  if (costUsd >= limitUsd) {
    const over = costUsd - limitUsd;
    return (
      <strong className="cost-over">
        {over < 0.005 ? `At ${limit}` : `${formatUsd(over)} over ${limit}`}
      </strong>
    );
  }
  const percent = Math.floor((costUsd / limitUsd) * 100);
  const share = costUsd > 0 && percent < 1 ? "Under 1%" : `${percent}%`;
  return percent >= LIMIT_MARKS[0] ? (
    <>
      <strong>Close to the limit.</strong> {share} of {wholeUsd(limitUsd)}
    </>
  ) : (
    `${share} of ${limit}`
  );
}

function PaceTile({ pace, limitUsd, month }: { pace: Pace; limitUsd: number; month: string }) {
  if (pace.kind === "early") {
    const few = pace.days < PACE_DAYS;
    return (
      <Tile name="pace" label="Pace" value={<span className="cost-early">Too early to say</span>}>
        <p>
          {few
            ? `A pace needs ${PACE_DAYS} full days in ${monthName(month)}. There ${
                pace.days === 1 ? "is 1" : `are ${pace.days}`
              } so far.`
            : `Cody ran on too few days in ${monthName(month)} to tell.`}
        </p>
      </Tile>
    );
  }
  const over = pace.usd > limitUsd;
  return (
    <Tile name="pace" label="Pace" value={formatUsd(pace.usd)}>
      <p>
        {over && <strong className="cost-over">Over the {wholeUsd(limitUsd)} limit. </strong>}
        By the end of {monthName(month)}, at {formatUsd(pace.average)} a day over {pace.days} full
        days.
      </p>
    </Tile>
  );
}

export function Tiles({
  report,
  range,
  onFailed,
}: {
  report: CostReport;
  range: CostRange;
  onFailed: () => void;
}) {
  const { costUsd, runs, failedRuns, failedUsd, limitUsd, today } = report;
  const month = isMonth(range);
  const now = range === monthOf(today);
  return (
    <div className={now ? "cost-tiles with-pace" : "cost-tiles"}>
      <Tile name="spent" label={now ? "Spent so far" : "Spent"} value={formatUsd(costUsd)}>
        {month && (
          <>
            <Meter
              label={`Used of the ${wholeUsd(limitUsd)} limit, in dollars`}
              value={costUsd}
              limit={limitUsd}
              marks={[LIMIT_MARKS[0]]}
            />
            <p>{limitWords(costUsd, limitUsd)}</p>
          </>
        )}
      </Tile>
      {now && (
        <PaceTile
          pace={paceOf(report.days, today, report.firstDay)}
          limitUsd={limitUsd}
          month={range}
        />
      )}
      <Tile name="runs" label="Runs" value={runs.toLocaleString("en-US")}>
        {runs > 0 && <p>{averageWords(costUsd / runs)}</p>}
      </Tile>
      <Tile name="failed" label="Failed" value={failedRuns ? formatUsd(failedUsd) : "None"}>
        {failedRuns > 0 && (
          <button type="button" className="today-link" onClick={onFailed}>
            {countRuns(failedRuns)}
          </button>
        )}
      </Tile>
    </div>
  );
}

const averageWords = (usd: number): string => {
  const words = formatUsd(usd);
  return words.startsWith("under") ? `${words} each` : `About ${words} each`;
};
