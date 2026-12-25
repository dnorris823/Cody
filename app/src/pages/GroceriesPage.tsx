// The grocery list (issue 50). It works in a store with no signal: the list and every change
// to it stay on the phone (src/lib/groceries.ts), so nothing here may wait for the server.

import { useEffect, useState } from "react";
import {
  bySection,
  type GroceryItem,
  inCart,
  isOpen,
  type PastItem,
  runningLow,
} from "../../shared/groceries.ts";
import { SECTION_NAME } from "../../shared/grocerySections.ts";
import { Icon } from "../components/Icon.tsx";
import { PageBox, useRoomy } from "../components/PageFrame.tsx";
import { AddGroceries } from "../groceries/AddGroceries.tsx";
import { ItemSheet } from "../groceries/ItemSheet.tsx";
import { GroceryRow } from "../groceries/Rows.tsx";
import { StoresSheet } from "../groceries/StoresSheet.tsx";
import { useSay } from "../groceries/say.ts";
import { changeGroceries, forgetRefused, useGroceries } from "../lib/groceries.ts";
import { todayHere } from "../lib/points.ts";
import { HeadPrint, SmallPrint } from "../themes/SmallPrint.tsx";
import "../today/today.css";
import "../groceries/groceries.css";

/** What is open on this device: a store's list, and whether somebody is in the store now. */
interface View {
  store: number | "any" | null;
  shopping: boolean;
}
const VIEW_KEY = "cody.groceries.view";

function useView(): [View, (patch: Partial<View>) => void] {
  const [view, setView] = useState<View>(() => {
    const plain: View = { store: null, shopping: false };
    try {
      return { ...plain, ...JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") };
    } catch {
      return plain;
    }
  });
  return [
    view,
    (patch) => {
      const next = { ...view, ...patch };
      setView(next);
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify(next));
      } catch {}
    },
  ];
}

export function GroceriesPage() {
  const [view, setView] = useView();
  return (
    <PageBox name={view.shopping ? "today groceries shopping" : "today groceries"}>
      <Groceries view={view} setView={setView} />
    </PageBox>
  );
}

function Groceries({ view, setView }: { view: View; setView: (patch: Partial<View>) => void }) {
  // With room for it, the cart and what runs low stand beside the list.
  const side = useRoomy();
  const groceries = useGroceries();
  const { items, stores, past, known, waiting, unsent, refused } = groceries;
  const [sheet, setSheet] = useState<"stores" | GroceryItem | null>(null);
  const [anyToo, setAnyToo] = useState(false);
  const { said, say, undo } = useSay();
  useScreenOn(view.shopping);

  const store = stores.find((s) => s.id === view.store) ?? null;
  const picked = store ? store.id : view.store === "any" && stores.length > 0 ? "any" : null;
  const open = items.filter(isOpen);
  const cart = items
    .filter((i) => inCart(i))
    .sort((a, b) => (b.boughtAt ?? "").localeCompare(a.boughtAt ?? ""));
  const forStore = (id: number | null) => open.filter((i) => i.storeId === id);
  const anywhere = forStore(null);
  const shown =
    picked === null
      ? open
      : picked === "any"
        ? anywhere
        : [...forStore(picked), ...(anyToo ? anywhere : [])];
  const groups = bySection(shown);

  function pick(next: View["store"]) {
    setView({ store: next });
    setAnyToo(false);
  }
  function check(item: GroceryItem) {
    const off = item.state === "open";
    keepPlace(item.key);
    changeGroceries([{ kind: "check", item: item.key, checked: off }]);
    say(
      off
        ? {
            text: `${item.name} is in the cart.`,
            undo: [{ kind: "check", item: item.key, checked: false }],
          }
        : null,
    );
  }
  function clear() {
    const keys = cart.map((i) => i.key);
    changeGroceries([{ kind: "clear", items: keys }]);
    say({
      text: `Cleared ${keys.length === 1 ? cart[0]?.name : `${keys.length} things`} from the cart.`,
      undo: [{ kind: "unclear", items: keys }],
    });
  }

  const low = !view.shopping && (
    <RunningLow
      low={runningLow(past, items, todayHere())}
      onAdd={(p) => {
        changeGroceries([{ kind: "add", name: p.name, amount: "", storeId: null, section: null }]);
        say(null);
      }}
    />
  );
  const inTheCart = (
    <section className="gro-cart" aria-label="In the cart">
      <div className="gro-cart-head">
        <h2>In the cart{cart.length > 0 && `, ${cart.length}`}</h2>
        {cart.length > 0 && (
          <button type="button" className="today-link" onClick={clear}>
            Clear
          </button>
        )}
      </div>
      {cart.length === 0 && <p>What you check off goes here.</p>}
      <ul>
        {cart.map((item) => (
          <GroceryRow
            key={item.key}
            item={item}
            unsent={unsent.has(item.key)}
            onCheck={() => check(item)}
          />
        ))}
      </ul>
    </section>
  );

  return (
    <>
      <header className="page-head gro-top">
        <h1>
          Groceries
          <HeadPrint />
        </h1>
        <div className="page-actions">
          <button type="button" className="secondary" onClick={() => setSheet("stores")}>
            Stores
          </button>
          <button
            type="button"
            className={view.shopping ? "primary" : "secondary"}
            aria-pressed={view.shopping}
            onClick={() => {
              setView({ shopping: !view.shopping });
              window.scrollTo({ top: 0 });
            }}
          >
            {view.shopping ? "Done shopping" : "Shop"}
          </button>
        </div>
      </header>
      <div className="page-body gro-split">
        <div className="gro-main">
          <AddGroceries groceries={groceries} store={store} say={say} />
          {stores.length > 0 && (
            <nav className="gro-tabs" aria-label="Stores">
              <Tab on={picked === null} count={open.length} onPick={() => pick(null)}>
                Everything
              </Tab>
              {stores.map((s) => (
                <Tab
                  key={s.id}
                  on={picked === s.id}
                  count={forStore(s.id).length}
                  onPick={() => pick(s.id)}
                >
                  {s.name}
                </Tab>
              ))}
              <Tab on={picked === "any"} count={anywhere.length} onPick={() => pick("any")}>
                Any store
              </Tab>
            </nav>
          )}
          <div role="status">
            {waiting > 0 && (
              <p className="gro-note">
                <Icon name="up" size={18} />
                <span>
                  {waiting === 1 ? "1 change is" : `${waiting} changes are`} only on this device.
                  Cody sends {waiting === 1 ? "it" : "them"} when it's back.
                </span>
              </p>
            )}
            {refused && (
              <p className="gro-note bad">
                <span>{refused}</span>
                <button type="button" className="today-link" onClick={forgetRefused}>
                  OK
                </button>
              </p>
            )}
          </div>
          {!side && low}
          <div className="gro-list">
            {groups.map((group) => (
              <section key={group.section} className="gro-group">
                <h2>{SECTION_NAME[group.section]}</h2>
                <ul>
                  {group.items.map((item) => (
                    <GroceryRow
                      key={item.key}
                      item={item}
                      store={
                        store && item.storeId === store.id
                          ? undefined
                          : stores.find((s) => s.id === item.storeId)
                      }
                      unsent={unsent.has(item.key)}
                      onCheck={() => check(item)}
                      onChange={() => setSheet(item)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          {shown.length === 0 && (
            <div className="gro-empty">
              <SmallPrint name="list" />
              <p>
                {!known
                  ? "The list shows here as soon as Cody answers."
                  : store
                    ? `Nothing to buy at ${store.name}.`
                    : cart.length > 0
                      ? "Everything is in the cart."
                      : "Nothing to buy."}
              </p>
            </div>
          )}
          {store && anywhere.length > 0 && (
            <button
              type="button"
              className="today-link gro-any"
              aria-pressed={anyToo}
              onClick={() => setAnyToo(!anyToo)}
            >
              {anyToo
                ? `Only what is for ${store.name}`
                : `Show ${anywhere.length} more for any store`}
            </button>
          )}
        </div>
        {side ? (
          <aside className="gro-side">
            {low}
            {inTheCart}
          </aside>
        ) : (
          cart.length > 0 && inTheCart
        )}
      </div>
      <div className="today-dock">
        <div role="status">
          {said && (
            <div className="today-toast">
              <span>{said.text}</span>
              {said.undo && (
                <button type="button" onClick={undo}>
                  Undo
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {sheet === "stores" && <StoresSheet stores={stores} onClose={() => setSheet(null)} />}
      {sheet !== null && sheet !== "stores" && (
        <ItemSheet item={sheet} stores={stores} say={say} onClose={() => setSheet(null)} />
      )}
    </>
  );
}

function Tab({
  on,
  count,
  onPick,
  children,
}: {
  on: boolean;
  count: number;
  onPick: () => void;
  children: string;
}) {
  return (
    <button type="button" aria-current={on} onClick={onPick}>
      {children} <small>{count}</small>
    </button>
  );
}

/** What is due to run out. A tap puts it on the list, and nothing gets there by itself. */
function RunningLow({ low, onAdd }: { low: PastItem[]; onAdd: (p: PastItem) => void }) {
  if (low.length === 0) return null;
  return (
    <section className="gro-low" aria-label="Running low?">
      <h2>Running low?</h2>
      <div className="gro-chips">
        {low.map((p) => (
          <button key={p.word} type="button" className="gro-chip" onClick={() => onAdd(p)}>
            <Icon name="plus" size={16} />
            {p.name}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Someone who goes through the list with the keyboard lands on the next thing to buy. */
function keepPlace(key: string): void {
  const all = [...document.querySelectorAll<HTMLElement>(".groceries .gro-check")];
  const at = all.findIndex((el) => el.dataset.key === key);
  if (at < 0 || document.activeElement !== all[at]) return;
  const next = all[at + 1] ?? all[at - 1];
  requestAnimationFrame(() => next?.isConnected && next.focus({ preventScroll: true }));
}

/** The screen stays on in the store, on a phone that can do that. */
function useScreenOn(on: boolean): void {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (over) void lock.release();
      } catch {
        // A phone that saves its battery says no.
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [on]);
}
