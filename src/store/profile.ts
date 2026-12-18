import { create } from "zustand";
import { persisted } from "./persist";

/** Personal account data the game doesn't expose: entered by hand, persisted locally. */
export const LIFESKILLS = ["Gathering", "Fishing", "Hunting", "Cooking", "Alchemy", "Processing", "Training", "Trading", "Farming", "Sailing", "Barter"] as const;
export type Lifeskill = (typeof LIFESKILLS)[number];
export const GRADES = ["Beginner", "Apprentice", "Skilled", "Professional", "Artisan", "Master", "Guru"] as const;
export type Grade = (typeof GRADES)[number];
export const GRADE_LEVELS: Record<Grade, number> = { Beginner: 10, Apprentice: 10, Skilled: 10, Professional: 10, Artisan: 10, Master: 30, Guru: 80 };

export interface LifeskillLevel { grade: Grade; level: number; mastery: number }
export interface Buff { id: string; name: string; expiresAt: number } // epoch ms
export interface Routine { id: string; name: string; period: "daily" | "weekly"; doneAt: number | null }

export interface ProfileState {
  energy: { current: number; max: number; at: number; minutesPerPoint: number };
  cp: { current: number; max: number };
  buffs: Buff[];
  lifeskills: Partial<Record<Lifeskill, LifeskillLevel>>;
  routines: Routine[];
  netWorthExtra: number; // silver/pearls/storage the user adds on top of gear worth
  setEnergy: (current: number, max?: number) => void;
  setEnergyRate: (minutesPerPoint: number) => void;
  setCp: (current: number, max?: number) => void;
  setBuff: (name: string, msLeft: number) => void;
  extendBuff: (id: string, ms: number) => void;
  removeBuff: (id: string) => void;
  setLifeskill: (s: Lifeskill, v: LifeskillLevel | null) => void;
  toggleRoutine: (id: string) => void;
  addRoutine: (name: string, period: "daily" | "weekly") => void;
  removeRoutine: (id: string) => void;
  setNetWorthExtra: (v: number) => void;
}

const DAY = 86400_000;
const DEFAULT_ROUTINES: Routine[] = [
  { id: "imperial-delivery", name: "Imperial Delivery", period: "daily", doneAt: null },
  { id: "guild-quest", name: "Guild Quest", period: "daily", doneAt: null },
  { id: "black-spirit-dailies", name: "Black Spirit dailies", period: "daily", doneAt: null },
  { id: "dark-rifts", name: "Dark Rifts", period: "daily", doneAt: null },
  { id: "atoraxxion", name: "Atoraxxion", period: "weekly", doneAt: null },
  { id: "black-shrine", name: "Black Shrine", period: "weekly", doneAt: null },
  { id: "vell", name: "Vell", period: "weekly", doneAt: null },
];

export const useProfile = create<ProfileState>()(
  persisted<ProfileState>("profile")((set) => ({
    energy: { current: 0, max: 0, at: Date.now(), minutesPerPoint: 3 },
    cp: { current: 0, max: 0 },
    buffs: [],
    lifeskills: {},
    routines: DEFAULT_ROUTINES,
    netWorthExtra: 0,
    setEnergy: (current, max) =>
      set((s) => ({ energy: { ...s.energy, current: Math.max(0, current), max: max ?? s.energy.max, at: Date.now() } })),
    setEnergyRate: (m) => set((s) => ({ energy: { ...currentEnergy(s.energy), minutesPerPoint: Math.max(0.5, m) } })),
    setCp: (current, max) => set((s) => ({ cp: { current: Math.max(0, current), max: max ?? s.cp.max } })),
    setBuff: (name, msLeft) =>
      set((s) => {
        const existing = s.buffs.find((b) => b.name === name);
        const expiresAt = Date.now() + msLeft;
        return existing
          ? { buffs: s.buffs.map((b) => (b.name === name ? { ...b, expiresAt } : b)) }
          : { buffs: [...s.buffs, { id: crypto.randomUUID(), name, expiresAt }] };
      }),
    extendBuff: (id, ms) =>
      set((s) => ({ buffs: s.buffs.map((b) => (b.id === id ? { ...b, expiresAt: Math.max(b.expiresAt, Date.now()) + ms } : b)) })),
    removeBuff: (id) => set((s) => ({ buffs: s.buffs.filter((b) => b.id !== id) })),
    setLifeskill: (k, v) =>
      set((s) => {
        const l = { ...s.lifeskills };
        if (v) l[k] = v;
        else delete l[k];
        return { lifeskills: l };
      }),
    toggleRoutine: (id) =>
      set((s) => ({ routines: s.routines.map((r) => (r.id === id ? { ...r, doneAt: isDone(r) ? null : Date.now() } : r)) })),
    addRoutine: (name, period) => set((s) => ({ routines: [...s.routines, { id: crypto.randomUUID(), name, period, doneAt: null }] })),
    removeRoutine: (id) => set((s) => ({ routines: s.routines.filter((r) => r.id !== id) })),
    setNetWorthExtra: (v) => set({ netWorthExtra: Math.max(0, v) }),
  })),
);

/** Energy regenerates while time passes: derive the live value instead of storing a ticking number. */
export function currentEnergy(e: ProfileState["energy"], now = Date.now()) {
  if (!e.max) return e;
  const gained = Math.floor((now - e.at) / 60000 / e.minutesPerPoint);
  return { ...e, current: Math.min(e.max, e.current + Math.max(0, gained)) };
}

/** Daily reset 00:00 UTC; weekly reset Thursday 00:00 UTC (BDO's weekly limits reset with Thursday maintenance). */
export function lastReset(period: "daily" | "weekly", now = Date.now()): number {
  const d = new Date(now);
  const day0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  if (period === "daily") return day0;
  const back = (d.getUTCDay() - 4 + 7) % 7; // 4 = Thursday
  return day0 - back * DAY;
}
export function nextReset(period: "daily" | "weekly", now = Date.now()): number {
  return lastReset(period, now) + (period === "daily" ? DAY : 7 * DAY);
}
export function isDone(r: Routine, now = Date.now()): boolean {
  return r.doneAt !== null && r.doneAt >= lastReset(r.period, now);
}
