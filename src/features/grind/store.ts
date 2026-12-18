import { create } from "zustand";
import { persisted } from "@/store/persist";
import type { HistoryEntry, Running, SortKey } from "./logic";

export type GrindView = "spots" | "tracker";

/** Persisted grind state (key bdc:grind). */
export interface GrindState {
  view: GrindView;
  // spot browser
  selected: number | null;
  search: string;
  category: string; // "" = all
  sort: SortKey;
  readyOnly: boolean;
  showDead: boolean;
  manualAp: number; // used when no character is set up in the Character Planner
  manualDp: number;
  useManual: boolean;
  // tracker
  activeSpot: number | null;
  running: Running | null;
  counts: Record<string, number>;
  agris: boolean;
  lootScroll: boolean;
  history: HistoryEntry[];
  // drop buffs used for every spot's silver/hr and drops/hr (Garmoth default = loot scroll Lv.2)
  buffScroll: 0 | 1 | 2;
  buffAgris: boolean;
  buffCoin: boolean; // Golden Blessing of Agris
  buffIds: number[]; // other Garmoth grind buffs that are running
  buffEcology: number; // Ecology knowledge drop rate %
  buffEvents: boolean; // list event buffs too
  set: (p: Partial<Omit<GrindState, "set">>) => void;
}

export const useGrind = create<GrindState>()(
  persisted<GrindState>("grind")((set) => ({
    view: "spots",
    selected: null,
    search: "",
    category: "",
    sort: "fit",
    readyOnly: false,
    showDead: false,
    manualAp: 0,
    manualDp: 0,
    useManual: false,
    activeSpot: null,
    running: null,
    counts: {},
    agris: false,
    lootScroll: false,
    history: [],
    buffScroll: 2,
    buffAgris: false,
    buffCoin: false,
    buffIds: [],
    buffEcology: 0,
    buffEvents: false,
    set: (p) => set(p),
  })),
);