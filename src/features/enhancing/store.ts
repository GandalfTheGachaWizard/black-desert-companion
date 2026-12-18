import { create } from "zustand";
import { persisted } from "@/store/persist";
import type { RealTap, TapResult } from "./math";

export type EnhTab = "sim" | "planner" | "caphras" | "cron" | "history";
export interface LogEntry extends TapResult { at: number; itemId: number; name: string; levels: number; costSoFar: number }
export interface Session { at: number; itemId: number; name: string; levels: number; fromLevel: number; toLevel: number; taps: number; successes: number; crons: number; fsStart: number; fsEnd: number; silver: number; bulk: boolean }

/** Persisted Gear & Enhancing state (key bdc:enhancing). */
export interface EnhState {
  tab: EnhTab;
  itemId: number;
  level: number; // current level (attempt level → level+1)
  fs: number;
  useCron: boolean;
  raw: boolean;
  usePity: boolean;
  gains: Record<string, number>; // "<levels>:<level>" → failstacks gained on fail (override)
  owned: { cron: number; memoryFragment: number; valksCry: number; adviceOfValks: number };
  log: LogEntry[];
  sessions: Session[];
  realTaps: RealTap[];
  plannerTarget: number;
  stackItem: string;
  caphras: { family: string; from: number; to: number; owned: number; dust: number };
  cronPlan: { from: number; to: number; fs: Record<string, number> };
  set: (p: Partial<Omit<EnhState, "set" | "pushLog" | "pushSession">>) => void;
  pushLog: (e: LogEntry[]) => void;
  pushSession: (s: Session) => void;
}

export const useEnhancing = create<EnhState>()(
  persisted<EnhState>("enhancing")((set, get) => ({
    tab: "sim",
    itemId: 739463, // Blackstar Swallowtail Fan (any item can be picked)
    level: 17,
    fs: 60,
    useCron: true,
    raw: false,
    usePity: true,
    gains: {},
    owned: { cron: 0, memoryFragment: 0, valksCry: 0, adviceOfValks: 0 },
    log: [],
    sessions: [],
    realTaps: [],
    plannerTarget: 20,
    stackItem: "hunger",
    caphras: { family: "20:boss_mainhand", from: 0, to: 10, owned: 0, dust: 0 },
    cronPlan: { from: 17, to: 20, fs: {} },
    set: (p) => set(p),
    pushLog: (e) => set({ log: [...e.reverse(), ...get().log].slice(0, 300) }),
    pushSession: (s) => set({ sessions: [s, ...get().sessions].slice(0, 500) }),
  })),
);
