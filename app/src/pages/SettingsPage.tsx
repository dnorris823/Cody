import { useState } from "react";
import {
  type ResolvedSetting,
  SETTING_GROUPS,
  SETTINGS,
  type SettingDef,
  type SettingGroup,
  type SettingValue,
} from "../../shared/settings.ts";
import type { AgentSpend } from "../../shared/types.ts";
import { NotificationsCard } from "../components/NotificationsCard.tsx";
import { Card, CodyLegend, Empty, ErrorNote, Page, timeAgo } from "../components/ui.tsx";
import { api, notifyChanged, send, setDevUser } from "../lib/api.ts";
import { useDevMode } from "../lib/connection.ts";
import { useSession, useShowsPoints } from "../lib/session.tsx";
import { useLoad } from "../lib/useLoad.ts";
import { LookCard } from "../themes/ThemePicker.tsx";

function Control({
  setting,
  value,
  onChange,
  id,
  label,
}: {
  setting: ResolvedSetting;
  value: SettingValue;
  onChange: (value: SettingValue) => void;
  id: string;
  /** What a screen reader calls it. */
  label?: string;
}) {
  const def = SETTINGS[setting.key];
  if (def.kind === "boolean") {
    return (
      <input
        id={id}
        type="checkbox"
        aria-label={label}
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
  const { data, error } = useLoad(() => api<ResolvedSetting[]>("/settings"));
  const [saveError, setSaveError] = useState<string | null>(null);

  async function save(key: string, scope: "family" | "mine", value: SettingValue | null) {
    setSaveError(null);
    try {
      await send("PUT", `/settings/${key}`, { scope, value });
      notifyChanged();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    }
  }

  const inGroup = (group: SettingGroup) =>
    data?.filter(({ key }) => {
      const def: SettingDef<SettingValue> = SETTINGS[key];
      return def.group === group && (showPoints || !def.needsPoints);
    });
  const [notifications, ...rest] = SETTING_GROUPS;

  return (
    <Page
      title="Settings"
      intro="The family sets a default. Anyone can override it for themselves."
    >
      <ErrorNote error={error ?? saveError} />
      <NotificationsCard />
      {notifications && (
        <SettingsCard
          title={notifications.title}
          settings={inGroup(notifications.group)}
          save={save}
        />
      )}
      {data && <LookCard settings={data} save={save} />}
      {rest.map(({ group, title }) => (
        <SettingsCard key={group} title={title} settings={inGroup(group)} save={save} />
      ))}
      {/* Costs, models and scheduled jobs matter to whoever runs Cody, not to
          everyone, so they start closed. */}
      <details className="admin-section">
        <summary>For whoever runs Cody</summary>
        <SettingsCard title="Chat model" settings={inGroup("admin")} save={save} />
        <SpendCard />
        <JobsCard />
      </details>
      <DevSwitcher />
    </Page>
  );
}

/** One section of settings, each with its family default and a personal override. */
function SettingsCard({
  title,
  settings,
  save,
}: {
  title: string;
  settings: ResolvedSetting[] | undefined;
  save: (key: string, scope: "family" | "mine", value: SettingValue | null) => void;
}) {
  if (!settings || settings.length === 0) return null;
  return (
    <Card title={title}>
      <div className="settings">
        <div className="settings-head" aria-hidden="true">
          <span />
          <span>Family default</span>
          <span>Just me</span>
        </div>
        {settings.map((setting) => {
          const def: SettingDef<SettingValue> = SETTINGS[setting.key];
          const overridden = setting.mine !== null;
          if (def.personal) {
            return (
              <div className="setting" key={setting.key}>
                <div>
                  <strong>{def.label}</strong>
                  <p className="muted small">{def.help}</p>
                </div>
                <div className="setting-cell personal">
                  <span className="cell-label">Just me</span>
                  <Control
                    id={`mine-${setting.key}`}
                    label={def.label}
                    setting={setting}
                    value={setting.effective}
                    onChange={(v) => save(setting.key, "mine", v)}
                  />
                </div>
              </div>
            );
          }
          return (
            <div className="setting" key={setting.key}>
              <div>
                <strong>{def.label}</strong>
                <p className="muted small">{def.help}</p>
              </div>
              <div className="setting-cell">
                <span className="cell-label">Family default</span>
                <Control
                  id={`family-${setting.key}`}
                  setting={setting}
                  value={setting.family}
                  onChange={(v) => save(setting.key, "family", v)}
                />
              </div>
              <div className="setting-cell">
                <span className="cell-label">Just me</span>
                <label className="inline">
                  <input
                    id={`override-${setting.key}`}
                    type="checkbox"
                    checked={overridden}
                    onChange={(e) =>
                      save(setting.key, "mine", e.target.checked ? setting.family : null)
                    }
                  />
                  Override
                </label>
                {overridden && (
                  <Control
                    id={`mine-${setting.key}`}
                    setting={setting}
                    value={setting.mine as SettingValue}
                    onChange={(v) => save(setting.key, "mine", v)}
                  />
                )}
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
