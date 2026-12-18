import { useSettings } from "@/store/settings";
import { navigate } from "@/app/router";
import { Pill } from "@/components/ui";
import { Logo } from "./Logo";

export const APP_VERSION = __APP_VERSION__;

export function TopBar() {
  const { region, familyName, guildName, set } = useSettings();
  return (
    <header className="flex h-[58px] shrink-0 items-center gap-3 border-b border-[#3a3122] bg-gradient-to-b from-[#171b22] to-[#11141a] px-5">
      <Logo size={26} />
      <span className="title-display truncate text-[17px] font-semibold tracking-[0.08em] text-gold-hi max-[700px]:hidden">BLACK DESERT COMPANION</span>
      <span className="rounded border border-line px-1.5 py-px text-[11px] text-ink-3 max-[900px]:hidden">v{APP_VERSION}</span>
      <div className="ml-auto flex items-center gap-4">
        <div className="flex items-center gap-1" title="Server region (market prices, boss schedule)">
          {(["eu", "na"] as const).map((r) => (
            <Pill key={r} on={region === r} onClick={() => set({ region: r })}>{r.toUpperCase()}</Pill>
          ))}
          {region !== "eu" && region !== "na" && <Pill on>{region.toUpperCase()}</Pill>}
        </div>
        <button className="truncate text-[13px] text-ink-2 hover:text-gold-hi max-[760px]:hidden" title="Edit in Settings" onClick={() => navigate("settings")}>
          Family: <span className="text-ink">{familyName || "set your family name"}</span>
          {guildName && <span className="text-ink-3"> • {guildName}</span>}
        </button>
      </div>
    </header>
  );
}