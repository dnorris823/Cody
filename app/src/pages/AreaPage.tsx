// One area's details page, at /chores/areas/:id: its name, what it covers,
// its owner, how fresh it is, and its chores.

import { useState } from "react";
import { useParams } from "react-router";
import { byGoesFirst } from "../../shared/tags.ts";
import type { AreaWithHealth, Chore } from "../../shared/types.ts";
import { AddChore, DESCRIPTION_MAX, OwnerPicker } from "../components/ChoreForms.tsx";
import { ChoreRow } from "../components/ChoreRow.tsx";
import { HealthMeter } from "../components/HealthMeter.tsx";
import { RecentChanges } from "../components/RecentChanges.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Card, Empty, ErrorNote, Page } from "../components/ui.tsx";
import { api, send } from "../lib/api.ts";
import { useLoad } from "../lib/useLoad.ts";
import { useSubmit } from "../lib/useSubmit.ts";
import { TextSetting } from "./ChorePage.tsx";

const BACK = { to: "/chores?tab=areas", label: "Areas" };

export function AreaPage() {
  const areaId = Number(useParams().id);
  const { data, error } = useLoad(
    async () => {
      const [areas, chores] = await Promise.all([
        api<AreaWithHealth[]>("/areas"),
        api<Chore[]>("/chores"),
      ]);
      return { areas, area: areas.find((a) => a.id === areaId) ?? null, chores };
    },
    { key: String(areaId) },
  );

  if (!data) {
    return (
      <Page title="Area" back={BACK}>
        <ErrorNote error={error} />
      </Page>
    );
  }
  if (!data.area) {
    return (
      <Page title="Area" back={BACK}>
        <Empty>This area isn't here.</Empty>
      </Page>
    );
  }
  return (
    <AreaDetails
      area={data.area}
      areas={data.areas}
      chores={data.chores.filter((c) => c.areaId === areaId)}
    />
  );
}

function AreaDetails({
  area,
  areas,
  chores,
}: {
  area: AreaWithHealth;
  areas: AreaWithHealth[];
  chores: Chore[];
}) {
  const [adding, setAdding] = useState(false);
  const { error, busy, submit } = useSubmit();
  const patch = (body: Record<string, unknown>) =>
    submit(() => send("PATCH", `/areas/${area.id}`, body));
  // Due first, so what needs doing is at the top. A "goes first" tag leads those.
  const sorted = [...chores].sort(
    (a, b) => Number(b.due) - Number(a.due) || (a.due ? byGoesFirst(a, b) : 0),
  );

  return (
    <Page
      title={area.name}
      intro={area.description || undefined}
      back={BACK}
      actions={
        <button type="button" className="secondary" onClick={() => setAdding(true)}>
          Add a chore here
        </button>
      }
    >
      <div className="stack">
        <Card title="Chores">
          {chores.length === 0 ? (
            <Empty>No chores in {area.name} yet.</Empty>
          ) : (
            <ul className="rows">
              {sorted.map((chore) => (
                <ChoreRow key={chore.id} chore={chore} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Details">
          <div className="detail-list">
            <TextSetting
              id="area-detail-name"
              label="Name"
              value={area.name}
              required
              maxLength={200}
              disabled={busy}
              onSave={(name) => patch({ name })}
            />
            <TextSetting
              id="area-detail-description"
              label="What it covers"
              hint="A few words, so everyone knows where this area starts and stops"
              value={area.description}
              placeholder="The upstairs bathroom, the hall closet and the towels"
              maxLength={DESCRIPTION_MAX}
              multiline
              disabled={busy}
              onSave={(description) => patch({ description })}
            />
            <div className="detail-row">
              <div className="detail-label">
                <span className="detail-name">Owner</span>
                <span className="muted small">Its chores go to the owner unless pinned</span>
              </div>
              <div className="detail-control">
                <OwnerPicker area={area} />
              </div>
            </div>
            {area.health !== null && (
              <div className="detail-row">
                <div className="detail-label">
                  <span className="detail-name">How fresh</span>
                  <span className="muted small">From its repeating chores</span>
                </div>
                <div className="detail-control">
                  <HealthMeter area={area} compact />
                </div>
              </div>
            )}
          </div>
          <ErrorNote error={error} />
        </Card>

        <RecentChanges entity="area" id={area.id} />
      </div>

      {adding && (
        <Sheet title={`Add a chore to ${area.name}`} onClose={() => setAdding(false)}>
          <AddChore areas={areas} areaId={area.id} onAdded={() => setAdding(false)} />
        </Sheet>
      )}
    </Page>
  );
}
