import { Chip, Stepper, Toggle, cx } from "@/components/ui";
import { DAY_LABELS, type WarDef } from "./schedule";
import { useWars } from "./wars";

/** Edit the guild war schedule (moved here from the removed Guild Management page). */
export function WarSchedule() {
  const g = useWars();
  const up = (id: string, p: Partial<WarDef>) => g.set({ wars: g.wars.map((w) => (w.id === id ? { ...w, ...p } : w)) });
  return (
    <div className="space-y-3">
      <p className="text-[11.5px] text-ink-3">Local time. Defaults: Node War Sun–Fri and Conquest War Sat at 20:00. Edit these to match your guild and server. They feed the boss timer grid and alerts.</p>
      {g.wars.map((w) => (
        <div key={w.id} className="space-y-2 rounded-md border border-line p-2.5">
          <div className="flex items-center gap-2">
            <Toggle checked={w.enabled} onChange={(v) => up(w.id, { enabled: v })} />
            <input className="field h-7 flex-1 px-2 text-[13px] font-semibold" value={w.label} onChange={(e) => up(w.id, { label: e.target.value })} />
            <Chip tone={w.kind === "Node War" ? "epic" : "bad"}>{w.kind}</Chip>
          </div>
          <div className="flex gap-1">
            {DAY_LABELS.map((d, i) => (
              <button key={d} type="button" onClick={() => up(w.id, { days: w.days.includes(i) ? w.days.filter((x) => x !== i) : [...w.days, i].sort() })}
                className={cx("h-7 flex-1 rounded border text-[11.5px]", w.days.includes(i) ? "border-gold/60 bg-gold/15 text-gold-hi" : "border-line text-ink-3 hover:text-ink")}>{d}</button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-[12.5px] text-ink-2">
            Start <input type="time" className="field num h-7 px-1.5 text-[13px]" value={w.start} onChange={(e) => e.target.value && up(w.id, { start: e.target.value })} />
            Length <Stepper value={w.durationMin} onChange={(v) => up(w.id, { durationMin: v })} min={10} max={240} step={5} width="w-12" /> min
          </div>
        </div>
      ))}
    </div>
  );
}
