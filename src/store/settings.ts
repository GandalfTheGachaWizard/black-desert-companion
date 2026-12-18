import { create } from "zustand";
import { persisted } from "./persist";

export type Region = "eu" | "na" | "sa" | "mena" | "asia" | "jp" | "kr" | "ru" | "tw" | "console_eu" | "console_na";
export const REGIONS: { id: Region; label: string }[] = [
  { id: "eu", label: "EU" }, { id: "na", label: "NA" }, { id: "sa", label: "SA" }, { id: "mena", label: "MENA" },
  { id: "asia", label: "SEA" }, { id: "jp", label: "JP" }, { id: "kr", label: "KR" }, { id: "ru", label: "RU" },
  { id: "tw", label: "TW" }, { id: "console_eu", label: "Console EU" }, { id: "console_na", label: "Console NA" },
];

export interface SettingsState {
  region: Region;
  familyName: string;
  guildName: string;
  pushNotifications: boolean;
  soundAlerts: boolean;
  warn15m: boolean; // extra warning 15 min before world bosses / wars
  bossWarnMinutes: number; // main pre-spawn alert
  marketRefreshMin: number;
  aiBriefs: boolean;
  aiModel: string; // "" = auto
  valuePack: boolean; // used by every tax calculation
  merchantRing: boolean;
  familyFame: number; // affects market tax bonus (0, 1000+, 4000+, 7000+)
  set: (p: Partial<Omit<SettingsState, "set">>) => void;
}

export const useSettings = create<SettingsState>()(
  persisted<SettingsState>("settings")((set) => ({
    region: "eu",
    familyName: "",
    guildName: "",
    pushNotifications: true,
    soundAlerts: true,
    warn15m: true,
    bossWarnMinutes: 5,
    marketRefreshMin: 15,
    aiBriefs: true,
    aiModel: "",
    valuePack: true,
    merchantRing: false,
    familyFame: 0,
    set: (p) => set(p),
  })),
);
