import { create } from "zustand";
import { persisted } from "@/store/persist";
import { DEFAULT_WATCH } from "@/data/watchlist-defaults.mjs";
import type { HistRange } from "@/services/marketHistory";
import { CATEGORIES, watchKey, type CategoryFilter, type Sort, type WatchCategory, type WatchItem } from "./logic";

/** Persisted Marketplace Tracker state (key bdc:market): watchlist, alerts, filters and selection. */
export interface MarketState {
  watch: WatchItem[];
  cat: CategoryFilter;
  favOnly: boolean;
  sort: Sort;
  selected: string | null; // watchKey or "hot:<id>"
  addTo: WatchCategory;
  calcQty: number;
  alertHeld: Record<string, boolean>; // "<key>:below|above" → condition held at the last check
  lastRefresh: number; // epoch ms of the last quote refresh (background scheduler)
  histRange: HistRange; // inspector history charts: 24h / 7d / 30d / 3 months
  queueAlerts: boolean; // notify when a watched item enters the registration queue
  layout: "classic" | "game"; // Marketplace page style: watchlist tracker or in-game Central Market
  gameMain: number | "watch" | "queue"; // in-game view: Central Market main category id, or your watchlist
  gameSub: number | null; // null = every sub-category of gameMain
  gameSort: { key: "name" | "price" | "stock" | "trades"; desc: boolean } | null; // null = market order
  set: (p: Partial<Omit<MarketState, "set" | "add" | "update" | "remove">>) => void;
  add: (id: number, cat: WatchCategory, enh?: number) => void;
  update: (key: string, p: Partial<WatchItem>) => void;
  remove: (key: string) => void;
}

const defaults = (): WatchItem[] =>
  CATEGORIES.flatMap((cat) => (DEFAULT_WATCH[cat] ?? []).map((w) => ({ id: w.id, enh: 0, cat, fav: false, below: null, above: null })));

export const useMarket = create<MarketState>()(
  persisted<MarketState>("market")((set, get) => ({
    watch: defaults(),
    cat: "All",
    favOnly: false,
    sort: { key: "name", desc: false },
    selected: null,
    addTo: "Materials",
    calcQty: 1,
    alertHeld: {},
    lastRefresh: 0,
    histRange: "7d",
    queueAlerts: true,
    layout: "classic",
    gameMain: "watch",
    gameSub: null,
    gameSort: null,
    set: (p) => set(p),
    add: (id, cat, enh = 0) => {
      const key = watchKey({ id, enh });
      if (!get().watch.some((w) => watchKey(w) === key)) set({ watch: [...get().watch, { id, enh, cat, fav: false, below: null, above: null }] });
      set({ selected: key });
    },
    update: (key, p) => {
      const next = get().watch.map((w) => (watchKey(w) === key ? { ...w, ...p } : w));
      // changing the tracked level changes the key; keep the selection on the moved row and drop duplicates
      const seen = new Set<string>();
      const dedup = next.filter((w) => (seen.has(watchKey(w)) ? false : (seen.add(watchKey(w)), true)));
      const sel = get().selected === key && p.enh !== undefined ? watchKey({ id: Number(key.split(":")[0]), enh: p.enh }) : get().selected;
      set({ watch: dedup, selected: sel });
    },
    remove: (key) => set({ watch: get().watch.filter((w) => watchKey(w) !== key), selected: get().selected === key ? null : get().selected }),
  })),
);
