import { useState } from "react";
import {
  type ResolvedSetting,
  SETTINGS,
  type SettingDef,
  type SettingValue,
} from "../../shared/settings.ts";
import { NotificationsCard } from "../components/NotificationsCard.tsx";
import { Card, Empty, ErrorNote, Page, timeAgo } from "../components/ui.tsx";
import { api, notifyChanged, send, setDevUser } from "../lib/api.ts";
import { useDevMode } from "../lib/connection.ts";
import { useSession } from "../lib/session.tsx";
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
  const def: SettingDef<SettingValue> = SETTINGS[setting.key];
  if (def.kind === "choice") {
    return (
      <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)}>
        {def.options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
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
  return (
    <input id={id} type="time" value={String(value)} onChange={(e) => onChange(e.target.value)} />
  );
}

export function SettingsPage() {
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

  return (
    <Page
      title="Settings"
      intro="The family sets a default. Anyone can override it for themselves."
    >
      <ErrorNote error={error ?? saveError} />
      <Card>
        <div className="settings">
          <div className="settings-head" aria-hidden="true">
            <span />
            <span>Family default</span>
            <span>Just me</span>
          </div>
          {data?.map((setting) => {
            const def = SETTINGS[setting.key];
            const overridden = setting.mine !== null;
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
      <NotificationsCard />
      <JobsCard />
      <DevSwitcher />
    </Page>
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
