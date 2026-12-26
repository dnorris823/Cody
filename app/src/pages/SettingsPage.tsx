import { type ReactNode, useState } from "react";
import { Link, useLocation } from "react-router";
import { countRuns, formatUsd, wholeUsd } from "../../shared/costs.ts";
import {
  type ResolvedSetting,
  SETTING_GROUPS,
  SETTINGS,
  type SettingDef,
  type SettingGroup,
  type SettingValue,
} from "../../shared/settings.ts";
import type { AgentSpend } from "../../shared/types.ts";
import { Icon } from "../components/Icon.tsx";
import { NotificationsCard } from "../components/NotificationsCard.tsx";
import { useRoomy } from "../components/PageFrame.tsx";
import {
  Differs,
  type SaveSetting,
  type Scope,
  ScopePicker,
  useSettings,
} from "../components/SettingScope.tsx";
import { Card, CodyLegend, Empty, ErrorNote, Page, timeAgo } from "../components/ui.tsx";
import { api, notifyChanged, setDevUser } from "../lib/api.ts";
import { useDevMode } from "../lib/connection.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";

function Control({
  setting,
  value,
  onChange,
  id,
}: {
  setting: ResolvedSetting;
  value: SettingValue;
  onChange: (value: SettingValue) => void;
  id: string;
}) {
  const def = SETTINGS[setting.key];
  if (def.kind === "boolean") {
    return (
      <input
        id={id}
        type="checkbox"
        checked={value === true}
        onChange={(e) => onChange(e.target.checked)}
      />
    );
  }
  if (def.kind === "number") {
    const range = "range" in def ? def.range : undefined;
    return <NumberControl id={id} value={Number(value)} range={range} onChange={onChange} />;
  }
  if (def.kind === "choice" && "choices" in def) {
    return (
      <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)}>
        {def.choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input id={id} type="time" value={String(value)} onChange={(e) => onChange(e.target.value)} />
  );
}

/** Saves when the person leaves the box, not on every keystroke. */
function NumberControl({
  id,
  value,
  range,
  onChange,
}: {
  id: string;
  value: number;
  range: { min: number; max: number } | undefined;
  onChange: (value: SettingValue) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [shown, setShown] = useState(value);
  // A save elsewhere changed the value. Show the new one.
  if (shown !== value) {
    setShown(value);
    setDraft(String(value));
  }
  return (
    <input
      id={id}
      className="setting-number"
      type="number"
      inputMode="numeric"
      min={range?.min ?? 0}
      max={range?.max}
      step={1}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const n = Number(draft);
        if (draft !== "" && Number.isInteger(n) && n !== value) onChange(n);
        else setDraft(String(value));
      }}
    />
  );
}

export function SettingsPage() {
  const showPoints = useShowsPoints();
  const { settings, error, save } = useSettings();
  const [scope, setScope] = useState<Scope>("mine");

  const inGroup = (group: SettingGroup) =>
    settings?.filter(({ key }) => {
      const def: SettingDef<SettingValue> = SETTINGS[key];
      return def.group === group && (showPoints || !def.needsPoints);
    }) ?? [];

  const content = (group: SettingGroup): ReactNode => (
    <>
      {group === "notifications" && <NotificationsCard />}
      {/* Yours are on a page of their own. What the family starts with stays here. */}
      {group === "briefs" && scope === "mine" ? (
        <Card>
          <p className="muted">What is in your briefs, what Cody is told, and when they come.</p>
          <Link to="/brief/settings">Customize your brief</Link>
        </Card>
      ) : (
        <SettingsCard settings={inGroup(group)} scope={scope} save={save} />
      )}
      {group === "admin" && (
        <>
          <SpendCard />
          <JobsCard />
        </>
      )}
    </>
  );

  return (
    <Page title="Settings">
      <ErrorNote error={error} />
      <ScopePicker scope={scope} onChange={setScope} />
      {settings && <Groups content={content} />}
      <DevSwitcher />
    </Page>
  );
}

/** The theme used to be here, and now has a page of its own. */
const ToThemes = () => (
  <Link to="/themes" className="to-themes">
    <span>
      <b>Themes</b>
      <small>Colors, pictures, and light or dark</small>
    </span>
    <Icon name="forward" />
  </Link>
);

/** The groups. On a phone each one unfolds. A wide page has them at the side of the open one. */
function Groups({ content }: { content: (group: SettingGroup) => ReactNode }) {
  const roomy = useRoomy();
  // A link such as /settings#admin opens that group.
  const { hash } = useLocation();
  const asked = SETTING_GROUPS.find(({ group }) => `#${group}` === hash)?.group;
  const [open, setOpen] = useState<SettingGroup>(asked ?? "notifications");
  if (roomy) {
    return (
      <div className="settings-split">
        <nav className="settings-nav" aria-label="Kinds of settings">
          {SETTING_GROUPS.map(({ group, title, about }) => (
            <button
              key={group}
              type="button"
              aria-current={group === open}
              onClick={() => setOpen(group)}
            >
              <b>{title}</b>
              <small>{about}</small>
            </button>
          ))}
          <ToThemes />
        </nav>
        <div className="stack">{content(open)}</div>
      </div>
    );
  }
  return (
    <div className="setting-groups">
      {SETTING_GROUPS.map(({ group, title, about }) => (
        <details key={group} id={group} className="setting-group" open={group === asked}>
          <summary>
            <span>
              <b>{title}</b>
              <small>{about}</small>
            </span>
            <Icon name="down" />
          </summary>
          {content(group)}
        </details>
      ))}
      <ToThemes />
    </div>
  );
}

/** One group's settings. Each has one control, and a line when yours isn't the family's. */
function SettingsCard({
  settings,
  scope,
  save,
}: {
  settings: ResolvedSetting[];
  scope: Scope;
  save: SaveSetting;
}) {
  const { users } = useSession();
  if (settings.length === 0) return null;
  return (
    <Card>
      <div className="settings">
        {settings.map((setting) => {
          const def: SettingDef<SettingValue> = SETTINGS[setting.key];
          const forAll = scope === "family" || def.familyOnly === true;
          // Nothing for the family to choose. Each person sets it for themselves.
          if (def.personal && forAll) return null;
          const saveTo = def.familyOnly ? "family" : scope;
          return (
            <div className="setting" key={setting.key}>
              <div>
                <label htmlFor={`setting-${setting.key}`}>
                  <strong>{def.label}</strong>
                </label>
                <p className="muted small">{def.help}</p>
                {def.familyOnly && scope === "mine" && users.length > 1 && (
                  <p className="setting-differs">The same for everyone.</p>
                )}
                <Differs setting={setting} scope={scope} save={save} />
              </div>
              <div className="setting-cell">
                <Control
                  id={`setting-${setting.key}`}
                  setting={setting}
                  value={forAll ? setting.family : setting.effective}
                  // The family's own value is no choice of mine, so mine goes.
                  onChange={(value) =>
                    save(
                      setting.key,
                      saveTo,
                      !forAll && !def.personal && value === setting.family ? null : value,
                    )
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** Development only: act as a different person without a second device. */
function DevSwitcher() {
  const dev = useDevMode();
  const { me, users } = useSession();
  if (!dev) return null;
  return (
    <Card title="Development">
      <label className="form">
        Act as
        <select
          id="dev-user"
          value={me.id}
          onChange={(e) => {
            setDevUser(Number(e.target.value));
            notifyChanged();
          }}
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
    </Card>
  );
}

interface JobStatus {
  name: string;
  lastRunAt: string;
  lastStatus: "ok" | "error" | "registered";
  lastError: string | null;
}

const STATUS_LABEL = { ok: "Ran", error: "Failed", registered: "Waiting for first run" } as const;

/** What Cody runs on a schedule, and whether the last run worked. */
function JobsCard() {
  const { data } = useLoad(() => api<JobStatus[]>("/jobs"));
  return (
    <Card title="Background jobs">
      {data && data.length === 0 && <Empty>No scheduled jobs yet.</Empty>}
      <ul className="feed">
        {data?.map((job) => (
          <li key={job.name}>
            <strong>{job.name}</strong>
            <span className={job.lastStatus === "error" ? "error" : "muted"}>
              {STATUS_LABEL[job.lastStatus]}
              {job.lastError ? `: ${job.lastError}` : ""}
            </span>
            <time dateTime={job.lastRunAt}>{timeAgo(job.lastRunAt)}</time>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** What Cody has cost this month, in a line. The rest is on the Costs page. */
function SpendCard() {
  const { data } = useLoad(() => api<AgentSpend>("/agent/spend"));
  return (
    <Card title="What Cody costs" aside={<Link to="/costs">See all costs</Link>}>
      {data && (
        <p className="spend-line">
          <strong>{formatUsd(data.costUsd)}</strong> this month, across {countRuns(data.runs)}
          {data.limitUsd !== undefined && `. The limit is ${wholeUsd(data.limitUsd)}`}.
        </p>
      )}
      <CodyLegend />
    </Card>
  );
}
