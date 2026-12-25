// Who looks after what, and what comes next in each area.

import { useState } from "react";
import type { AreaWithHealth, Chore } from "../../shared/types.ts";
import { AddArea } from "../components/ChoreForms.tsx";
import { Icon } from "../components/Icon.tsx";
import { PageHead } from "../components/PageFrame.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { AreaOrder, Areas } from "../house/Areas.tsx";
import "../house/house.css";
import { api } from "../lib/api.ts";
import { useAreaSort } from "../lib/areaList.ts";
import { useLoad } from "../lib/useLoad.ts";
import { Frame } from "../today/Frame.tsx";

interface AreasData {
  areas: AreaWithHealth[];
  chores: Chore[];
}

export function AreasPage() {
  const { data, error } = useLoad<AreasData>(async () => {
    const [areas, chores] = await Promise.all([
      api<AreaWithHealth[]>("/areas"),
      api<Chore[]>("/chores"),
    ]);
    return { areas, chores };
  });
  const [sort, setSort] = useAreaSort();
  const [adding, setAdding] = useState(false);
  const close = () => setAdding(false);
  return (
    <Frame name="areas">
      <PageHead
        title="Areas"
        actions={
          <>
            {data && data.areas.length > 1 && <AreaOrder sort={sort} onSort={setSort} />}
            <button type="button" className="secondary" onClick={() => setAdding(true)}>
              <Icon name="plus" size={18} />
              Add an area
            </button>
          </>
        }
      />
      <div className="page-body">
        <ErrorNote error={error} />
        {data && <Areas {...data} sort={sort} />}
      </div>
      {adding && (
        <Sheet title="Add an area" onClose={close} side>
          <AddArea onAdded={close} />
        </Sheet>
      )}
    </Frame>
  );
}
