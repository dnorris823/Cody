import { type ReactNode, useState } from "react";
import {
  choiceLabel,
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
import { Card, CodyLegend, Empty, ErrorNote, Page, timeAgo } from "../components/ui.tsx";
import { api, notifyChanged, send, setDevUser } from "../lib/api.ts";
import { useDevMode } from "../lib/connection.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { PretendWeather } from "../themes/PretendWeather.tsx";
import { LookCard } from "../themes/ThemePicker.tsx";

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

/** Whose choice the page changes: only yours, or the default for everyone. */
export type Scope = "mine" | "family";
export type SaveSetting = (key: string, scope: Scope, value: SettingValue | null) => void;

export function SettingsPage() {
  const { users } = useSession();
  const showPoints = useShowsPoints();
  const { data, error } = useLoad(() => api<ResolvedSetting[]>("/settings"));
  const [saveError, setSaveError] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("mine");
  const alone = users.length === 1;

  const save: SaveSetting = async (key, scope, value) => {
    setSaveError(null);
    try {
      await send("PUT", `/settings/${key}`, { scope, value });
      notifyChanged();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    }
  };

  const inGroup = (group: SettingGroup) =>
    data?.filter(({ key }) => {
      const def: SettingDef<SettingValue> = SETTINGS[key];
      return def.group === group && (showPoints || !def.needsPoints);
    }) ?? [];

  const content = (group: SettingGroup): ReactNode =>
    data && (
      <>
        {group === "notifications" && <NotificationsCard />}
        {group === "look" ? (
          <LookCard settings={data} scope={scope} save={save} />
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
      <ErrorNote error={error ?? saveError} />
      {!alone && (
        <div className="settings-scope">
          <fieldset className="segmented" aria-label="Whose settings">
            <button type="button" aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>
              For me
            </button>
            <button
              type="button"
              aria-pressed={scope === "family"}
              onClick={() => setScope("family")}
            >
              For the family
            </button>
          </fieldset>
          <p className="muted small">
            {scope === "mine"
              ? "What you change here is only for you."
              : "What you change here is for everyone who hasn't set their own."}
          </p>
        </div>
      )}
      {data && <Groups content={content} />}
      <DevSwitcher />
    </Page>
  );
}

/** The groups. On a phone each one unfolds. A wide page has them at the side of the open one. */
function Groups({ content }: { content: (group: SettingGroup) => ReactNode }) {
  const roomy = useRoomy();
  const [open, setOpen] = useState<SettingGroup>("look");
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
        </nav>
        <div className="stack">{content(open)}</div>
      </div>
    );
  }
  return (
    <div className="setting-groups">
      {SETTING_GROUPS.map(({ group, title, about }) => (
        <details key={group} className="setting-group">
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
  if (settings.length === 0) return null;
  return (
    <Card>
      <div className="settings">
        {settings.map((setting) => {
          const def: SettingDef<SettingValue> = SETTINGS[setting.key];
          const forAll = scope === "family";
          // Nothing for the family to choose. Each person sets it for themselves.
          if (def.personal && forAll) return null;
          return (
            <div className="setting" key={setting.key}>
              <div>
                <label htmlFor={`setting-${setting.key}`}>
                  <strong>{def.label}</strong>
                </label>
                <p className="muted small">{def.help}</p>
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
                      scope,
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

/** Says so when yours isn't the family's, and offers the family's. */
export function Differs({
  setting,
  scope,
  save,
}: {
  setting: ResolvedSetting;
  scope: Scope;
  save: SaveSetting;
}) {
  const def: SettingDef<SettingValue> = SETTINGS[setting.key];
  if (def.personal || setting.mine === null) return null;
  if (scope === "family") {
    return (
      <p className="setting-differs">You have your own: {shownValue(setting, setting.mine)}.</p>
    );
  }
  return (
    <p className="setting-differs">
      Only for you. The family has {shownValue(setting, setting.family)}.
      <button type="button" className="today-link" onClick={() => save(setting.key, "mine", null)}>
        Use the family's
      </button>
    </p>
  );
}

/** "8:00 PM", "off", "Draft a plan". */
function shownValue({ key }: ResolvedSetting, value: SettingValue): string {
  const def: SettingDef<SettingValue> = SETTINGS[key];
  if (def.kind !== "time") return choiceLabel(key, value);
  const [hours = 0, minutes = 0] = String(value).split(":").map(Number);
  return new Date(2027, 0, 1, hours, minutes).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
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
      <PretendWeather />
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

/** What each kind of agent run is called on screen. */
const KIND_LABEL: Record<string, string> = {
  chat: "Chat",
  tell: "Tell Cody",
  plan: "Plan drafts",
  reset: "Sunday reset",
  offers: "Looking for events",
  breakdown: "Break down",
  perks: "Perks",
  title: "Chat titles",
  brief: "Briefs",
};

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** Dollars to the cent. A cost that rounds to $0.00 but is not zero says so. */
function formatUsd(amount: number): string {
  if (amount > 0 && amount < 0.005) return "under $0.01";
  return usd.format(amount);
}

function questions(runs: number): string {
  return `${runs} ${runs === 1 ? "question" : "questions"}`;
}

/** What Cody has cost this month. Everyone in the family sees it. */
function SpendCard() {
  const { data } = useLoad(() => api<AgentSpend>("/agent/spend"));
  return (
    <Card title="What Cody costs">
      {data && (
        <p>
          Cody this month: <strong>{formatUsd(data.costUsd)}</strong> across {questions(data.runs)}
        </p>
      )}
      {data && data.byKind.length === 0 && (
        <Empty>Nobody has asked Cody anything this month.</Empty>
      )}
      <ul className="feed">
        {data?.byKind.map((k) => (
          <li key={k.kind}>
            <strong>{KIND_LABEL[k.kind] ?? k.kind}</strong>
            <span className="muted">{questions(k.runs)}</span>
            <span>{formatUsd(k.costUsd)}</span>
          </li>
        ))}
      </ul>
      <CodyLegend />
    </Card>
  );
}
