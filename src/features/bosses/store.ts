import { create } from "zustand";
import { persisted } from "@/store/persist";

export type Layer = "world" | "field" | "node" | "conquest";

interface BossesState {
  muted: string[]; // boss ids with alerts off
  layers: Record<Layer, boolean>; // weekly grid filters
  set: (p: Partial<Omit<BossesState, "set" | "toggleMute">>) => void;
  toggleMute: (id: string) => void;
}

export const useBosses = create<BossesState>()(
  persisted<BossesState>("bosses")((set) => ({
    muted: [],
    layers: { world: true, field: true, node: true, conquest: true },
    set: (p) => set(p),
    toggleMute: (id) => set((s) => ({ muted: s.muted.includes(id) ? s.muted.filter((x) => x !== id) : [...s.muted, id] })),
  })),
);
