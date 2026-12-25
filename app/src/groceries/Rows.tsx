import type { GroceryItem, GroceryStore } from "../../shared/groceries.ts";
import { Icon } from "../components/Icon.tsx";

/** One thing to buy. The whole row checks it off, and the pencil changes it. */
export function GroceryRow({
  item,
  store,
  unsent,
  onCheck,
  onChange,
}: {
  item: GroceryItem;
  /** Left out when the list shows one store. */
  store?: GroceryStore | undefined;
  unsent: boolean;
  onCheck: () => void;
  onChange?: () => void;
}) {
  const done = item.state === "cart";
  return (
    <li className={done ? "gro-row done" : "gro-row"}>
      {/* biome-ignore lint/a11y/useSemanticElements: the whole row is the box to tick */}
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        className="gro-check"
        data-key={item.key}
        onClick={onCheck}
      >
        <span className="gro-tick">
          <Icon name="chores" size={18} />
        </span>
        <span className="gro-name">
          <b>{item.name}</b>
          {(item.amount || store) && (
            <small>{[item.amount, store?.name].filter(Boolean).join(" · ")}</small>
          )}
        </span>
        {unsent && (
          <span className="gro-unsent" title="Not sent yet">
            <Icon name="up" size={16} />
            <span className="sr-only">Not sent yet</span>
          </span>
        )}
      </button>
      {onChange && (
        <button
          type="button"
          className="gro-change"
          aria-label={`Change ${item.name}`}
          onClick={onChange}
        >
          <Icon name="compose" size={18} />
        </button>
      )}
    </li>
  );
}
