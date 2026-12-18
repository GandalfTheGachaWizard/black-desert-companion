import { create } from "zustand";
import { persisted } from "@/store/persist";
import { PREFIX } from "@/services/storageService";
import { DEFAULT_WARS, type WarDef } from "./schedule";

/** Your guild's war schedule (local time): feeds the boss grid, the alert queue and war notifications. Key bdc:wars. */
export interface WarsState { wars: WarDef[]; set: (p: Partial<Omit<WarsState, "set">>) => void }

/** Carry over the schedule from the removed Guild Management page (bdc:guild). */
function initialWars(): WarDef[] {
  try {
    const old = JSON.parse(localStorage.getItem(PREFIX + "guild") ?? "null");
    if (Array.isArray(old?.state?.wars) && old.state.wars.length) return old.state.wars;
  } catch {
    /* no old data */
  }
  return DEFAULT_WARS;
}

export const useWars = create<WarsState>()(persisted<WarsState>("wars")((set) => ({ wars: initialWars(), set: (p) => set(p) })));
