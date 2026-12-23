// The list on the Chores tab. Its rows have fixed places, so a filter turns the
// cards over where they are.

import type { ChoreListProps } from "../parts.ts";
import { BoardRow, Places } from "./BoardRow.tsx";

export function ChoreBoard({ chores, areas }: ChoreListProps) {
  return (
    <Places name="chores" items={chores}>
      {(chore) => (
        <BoardRow
          key={chore.id}
          chore={chore}
          areaName={areas.find((a) => a.id === chore.areaId)?.name}
        />
      )}
    </Places>
  );
}
