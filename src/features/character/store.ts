import { create } from "zustand";
import { persisted } from "@/store/persist";
import { mergeSync, type Character, type GearPiece, type Preset, type Score, type SlotKey, type Spec, DEFAULT_BUFFS } from "./logic";

/** Persisted Character Planner state (key bdc:character). */
export interface CharacterState {
  characters: Character[];
  mainKey: string | null;
  viewKey: string | null; // character shown on the page
  presetIdx: Record<string, number>; // character key → preset index
  buffs: number[]; // active Garmoth consumable ids
  buffPills: number[]; // consumables shown as pills
  vellOn: boolean;
  autoSync: boolean;
  serverBuff: { sun: boolean; moon: boolean };
  selectedSlot: SlotKey | null;
  set: (p: Partial<Pick<CharacterState, "mainKey" | "viewKey" | "buffs" | "buffPills" | "vellOn" | "autoSync" | "serverBuff" | "selectedSlot">>) => void;
  upsert: (c: Character) => void;
  addManual: () => string;
  update: (key: string, p: Partial<Pick<Character, "name" | "classId" | "spec" | "level">>) => void;
  remove: (key: string) => void;
  setPreset: (key: string, idx: number) => void;
  updatePreset: (key: string, idx: number, p: Partial<Preset>) => void;
  addPreset: (key: string, name: string, copyFrom?: number) => void;
  removePreset: (key: string, idx: number) => void;
  setPiece: (key: string, idx: number, slot: SlotKey, piece: GearPiece | null) => void;
  setScore: (key: string, idx: number, score: Score) => void;
}

const uid = () => Math.random().toString(36).slice(2, 10);
const mapChar = (cs: Character[], key: string, f: (c: Character) => Character) => cs.map((c) => (c.key === key ? f(c) : c));
const mapPreset = (c: Character, idx: number, f: (p: Preset) => Preset): Character => ({ ...c, presets: c.presets.map((p, i) => (i === idx ? f(p) : p)) });

export const useCharacter = create<CharacterState>()(
  persisted<CharacterState>("character")((set, get) => ({
    characters: [],
    mainKey: null,
    viewKey: null,
    presetIdx: {},
    buffs: [],
    buffPills: DEFAULT_BUFFS,
    vellOn: false,
    autoSync: true,
    serverBuff: { sun: false, moon: false },
    selectedSlot: null,
    set: (p) => set(p),
    upsert: (c) => {
      const old = get().characters.find((x) => x.key === c.key);
      const merged = mergeSync(old, c);
      const characters = old ? mapChar(get().characters, c.key, () => merged) : [...get().characters, merged];
      const idx = get().presetIdx[c.key] ?? 0;
      set({
        characters, mainKey: get().mainKey ?? c.key, viewKey: get().viewKey ?? c.key,
        presetIdx: { ...get().presetIdx, [c.key]: Math.min(idx, merged.presets.length - 1) },
      });
    },
    addManual: () => {
      const key = `manual:${uid()}`;
      const c: Character = {
        key, source: "manual", name: "New character", classId: 5, spec: "succ" as Spec, level: 61, syncedAt: null,
        presets: [{ id: uid(), name: "Main", score: { ap: 0, aap: 0, dp: 0 }, gear: {}, baseGear: {} }],
      };
      set({ characters: [...get().characters, c], mainKey: get().mainKey ?? key, viewKey: key, presetIdx: { ...get().presetIdx, [key]: 0 } });
      return key;
    },
    update: (key, p) => set({ characters: mapChar(get().characters, key, (c) => ({ ...c, ...p })) }),
    remove: (key) => {
      const characters = get().characters.filter((c) => c.key !== key);
      const first = characters[0]?.key ?? null;
      set({ characters, mainKey: get().mainKey === key ? first : get().mainKey, viewKey: get().viewKey === key ? first : get().viewKey });
    },
    setPreset: (key, idx) => set({ presetIdx: { ...get().presetIdx, [key]: idx } }),
    updatePreset: (key, idx, p) => set({ characters: mapChar(get().characters, key, (c) => mapPreset(c, idx, (x) => ({ ...x, ...p }))) }),
    addPreset: (key, name, copyFrom) => {
      const c = get().characters.find((x) => x.key === key);
      if (!c) return;
      const src = copyFrom !== undefined ? c.presets[copyFrom] : undefined;
      const p: Preset = src ? { ...structuredClone(src), id: uid(), name } : { id: uid(), name, score: { ap: 0, aap: 0, dp: 0 }, gear: {}, baseGear: {} };
      set({ characters: mapChar(get().characters, key, (x) => ({ ...x, presets: [...x.presets, p] })), presetIdx: { ...get().presetIdx, [key]: c.presets.length } });
    },
    removePreset: (key, idx) => {
      const c = get().characters.find((x) => x.key === key);
      if (!c || c.presets.length <= 1) return;
      const cur = get().presetIdx[key] ?? 0;
      const next = cur > idx ? cur - 1 : cur === idx ? Math.max(0, idx - 1) : cur;
      set({
        characters: mapChar(get().characters, key, (x) => ({ ...x, presets: x.presets.filter((_, i) => i !== idx) })),
        presetIdx: { ...get().presetIdx, [key]: next },
      });
    },
    setPiece: (key, idx, slot, piece) =>
      set({
        characters: mapChar(get().characters, key, (c) => mapPreset(c, idx, (p) => {
          const gear = { ...p.gear };
          if (piece) gear[slot] = piece; else delete gear[slot];
          return { ...p, gear };
        })),
      }),
    // a manually entered score belongs to the gear shown right now
    setScore: (key, idx, score) => set({ characters: mapChar(get().characters, key, (c) => mapPreset(c, idx, (p) => ({ ...p, score, baseGear: structuredClone(p.gear) }))) }),
  })),
);
