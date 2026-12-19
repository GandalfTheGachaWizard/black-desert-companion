import { create } from "zustand";
import { persisted } from "@/store/persist";
import { DEFAULT_GATHER, type GatherSettings, type Skill } from "./logic";

export type LifeView = "best" | "planner" | "gathering" | "sailing" | "royal";
/** Column sort of one table (key = column id, desc = high → low). */
export interface TableSort { key: string; desc: boolean }

/** Persisted life-skill state (key bdc:lifeskill). Level index: Beginner 1 = 1 … Guru 1 = 81 (BDO Workshop's scale). */
export interface LifeState {
  view: LifeView;
  levels: Record<Skill, number>;
  mastery: Record<Skill, number>;
  cookingSeconds: number;
  alchemySeconds: number;
  processingSuccess: number;
  massProcess: boolean;
  sellRare: boolean;
  sellSides: boolean;
  treasures: boolean;
  craftSubs: boolean; // ingredients: craft them yourself when that's cheaper than buying
  // best silver/h
  skills: Skill[];
  search: string;
  minSales: number; // hide products selling fewer per day (snapshot)
  // planner
  product: number | null;
  crafts: number;
  modes: Record<string, "buy" | "craft">;
  // gathering
  gather: GatherSettings;
  gatherCategory: number | null;
  // sailing: ship upgrade planner (materials you own, shared by every route)
  sail: { route: string; have: Record<string, number>; view: "parts" | "all"; hideDone: boolean };
  // royal workshop
  tradingLevel: number;
  bargain: boolean;
  /** Column sort per table ("best", "gathering", "royal"); missing = the table's default (silver/hour, high → low). */
  sorts: Record<string, TableSort>;
  /** Top crafts from the last ranking (for the dashboard, which doesn't load every price). */
  lastTop: { id: number; name: string; skill: Skill; perHour: number; at: number }[];
  set: (p: Partial<Omit<LifeState, "set">>) => void;
}

export const useLife = create<LifeState>()(
  persisted<LifeState>("lifeskill")((set) => ({
    view: "best",
    levels: { cooking: 81, alchemy: 81, processing: 81 },
    mastery: { cooking: 1000, alchemy: 1000, processing: 1000 },
    cookingSeconds: 1.1,
    alchemySeconds: 1.1,
    processingSuccess: 100,
    massProcess: true,
    sellRare: true,
    sellSides: true,
    treasures: true,
    craftSubs: false,
    skills: ["cooking", "alchemy", "processing"],
    search: "",
    minSales: 1000,
    product: null,
    crafts: 1000,
    modes: {},
    gather: DEFAULT_GATHER,
    gatherCategory: null,
    sail: { route: "advance", have: {}, view: "parts", hideDone: false },
    tradingLevel: 1,
    bargain: true,
    sorts: {},
    lastTop: [],
    set: (p) => set(p),
  })),
);