import { useEffect, useState } from "react";
import { X, Check, Plus, Trash2, Timer, Bell } from "lucide-react";
import { useAlerts } from "@/store/alerts";
import { useProfile, isDone, nextReset } from "@/store/profile";
import { useNow } from "@/lib/hooks";
import { ago, duration, shortDuration } from "@/lib/format";
import { Chip, cx, Empty, SubTabs } from "@/components/ui";

const HOUR = 3600_000;

export function BlackSpiritDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<"alerts" | "routine" | "buffs">("alerts");
  const alerts = useAlerts();
  useEffect(() => {
    if (open && tab === "alerts") alerts.markAllRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, alerts.items.length]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40" onMouseDown={onClose}>
      <aside className="absolute bottom-0 left-[232px] top-[58px] flex w-[420px] flex-col border-r border-gold/40 bg-panel shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center gap-2 px-4 pt-4">
          <h2 className="title-display text-[17px] text-gold-hi">Black Spirit</h2>
          <button className="btn-ghost ml-auto" onClick={onClose} aria-label="close"><X size={16} /></button>
        </header>
        <div className="px-4 pt-2">
          <SubTabs value={tab} onChange={setTab} options={[{ id: "alerts", label: "Alerts" }, { id: "routine", label: "Daily & Weekly" }, { id: "buffs", label: "Buffs" }]} />
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-4">
          {tab === "alerts" && <AlertsList />}
          {tab === "routine" && <RoutineList />}
          {tab === "buffs" && <BuffList />}
        </div>
      </aside>
    </div>
  );
}

function AlertsList() {
  const { items, remove, clear } = useAlerts();
  if (!items.length) return <Empty title="No alerts" icon={<Bell size={24} />}>Boss spawns, price alerts, buff expiry and reset reminders show up here.</Empty>;
  return (
    <div className="space-y-2">
      <div className="flex justify-end"><button className="btn-ghost text-[12px]" onClick={clear}>Clear all</button></div>
      {items.map((a) => (
        <div key={a.id} className="group rounded-md border border-line bg-elevated/60 p-2.5">
          <div className="flex items-center gap-2">
            <Chip tone={a.kind === "boss" ? "warn" : a.kind === "market" ? "good" : a.kind === "buff" ? "epic" : "gold"}>{a.kind}</Chip>
            <span className="text-[11px] text-ink-3">{ago(a.at)}</span>
            <button className="ml-auto text-ink-3 opacity-0 hover:text-bad group-hover:opacity-100" onClick={() => remove(a.id)} aria-label="dismiss"><X size={13} /></button>
          </div>
          <div className="mt-1 font-medium">{a.title}</div>
          {a.body && <div className="text-[12.5px] text-ink-2">{a.body}</div>}
        </div>
      ))}
    </div>
  );
}

export function RoutineList({ compact }: { compact?: boolean }) {
  const now = useNow(1000);
  const { routines, toggleRoutine, addRoutine, removeRoutine } = useProfile();
  const [name, setName] = useState("");
  const [period, setPeriod] = useState<"daily" | "weekly">("daily");
  return (
    <div className="space-y-4">
      {(["daily", "weekly"] as const).map((p) => (
        <div key={p}>
          <div className="mb-1.5 flex items-center">
            <span className="section-label">{p === "daily" ? "Daily" : "Weekly"}</span>
            <span className="num ml-auto flex items-center gap-1 text-[11.5px] text-warn"><Timer size={12} />resets in {duration(nextReset(p, now) - now)}</span>
          </div>
          <ul className="space-y-1">
            {routines.filter((r) => r.period === p).map((r) => {
              const done = isDone(r, now);
              return (
                <li key={r.id} className="group flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-elevated">
                  <button onClick={() => toggleRoutine(r.id)} className={cx("grid h-4.5 w-4.5 place-items-center rounded border", done ? "border-good bg-good/20 text-good" : "border-line")} aria-label="toggle">
                    {done && <Check size={12} />}
                  </button>
                  <span className={cx("text-[13px]", done && "text-ink-3 line-through")}>{r.name}</span>
                  {!compact && <button className="ml-auto text-ink-3 opacity-0 hover:text-bad group-hover:opacity-100" onClick={() => removeRoutine(r.id)} aria-label="remove"><Trash2 size={13} /></button>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {!compact && (
        <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { addRoutine(name.trim(), period); setName(""); } }}>
          <input className="field flex-1" placeholder="Add a task…" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="field" value={period} onChange={(e) => setPeriod(e.target.value as "daily" | "weekly")}><option value="daily">Daily</option><option value="weekly">Weekly</option></select>
          <button className="btn" type="submit"><Plus size={14} /></button>
        </form>
      )}
    </div>
  );
}

export const BUFF_PRESETS: { name: string; hours: number }[] = [
  { name: "Value Pack", hours: 24 * 30 },
  { name: "Kamasylve's Blessing", hours: 24 * 30 },
  { name: "Secret Book of Old Moon", hours: 24 * 30 },
  { name: "Merchant's Ring", hours: 24 * 30 },
  { name: "Tent", hours: 24 * 30 },
];

export function BuffList() {
  const now = useNow(1000);
  const { buffs, setBuff, extendBuff, removeBuff } = useProfile();
  const [name, setName] = useState("");
  const [days, setDays] = useState(30);
  return (
    <div className="space-y-2">
      {buffs.length === 0 && <div className="text-[12.5px] text-ink-3">No active buffs. Add the ones you have running to get a reminder before they end.</div>}
      {buffs.map((b) => {
        const left = b.expiresAt - now;
        return (
          <div key={b.id} className="flex items-center gap-2 rounded-md border border-line bg-elevated/60 px-2.5 py-1.5">
            <span className="flex-1 text-[13px]">{b.name}</span>
            <span className={cx("num text-[12px]", left <= 0 ? "text-bad" : left < 24 * HOUR ? "text-warn" : "text-ink-2")}>{shortDuration(left)}</span>
            <button className="btn h-6 px-2 text-[11px]" onClick={() => extendBuff(b.id, 24 * HOUR)} title="Extend by 1 day">+1d</button>
            <button className="btn h-6 px-2 text-[11px]" onClick={() => extendBuff(b.id, 7 * 24 * HOUR)} title="Extend by 7 days">+7d</button>
            <button className="btn h-6 px-2 text-[11px]" onClick={() => extendBuff(b.id, 30 * 24 * HOUR)} title="Extend by 30 days">+30d</button>
            <button className="text-ink-3 hover:text-bad" onClick={() => removeBuff(b.id)} aria-label="remove"><Trash2 size={13} /></button>
          </div>
        );
      })}
      <div className="pt-2">
        <div className="section-label mb-1.5">Add buff</div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {BUFF_PRESETS.filter((p) => !buffs.some((b) => b.name === p.name)).map((p) => (
            <button key={p.name} className="pill" onClick={() => { setName(p.name); }}>{p.name}</button>
          ))}
        </div>
        <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (name.trim() && days > 0) { setBuff(name.trim(), days * 24 * HOUR); setName(""); } }}>
          <input className="field flex-1" placeholder="Buff name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="field num w-16" type="number" min={0.1} step={0.5} value={days} onChange={(e) => setDays(Number(e.target.value))} title="Days left" />
          <span className="self-center text-[12px] text-ink-3">days</span>
          <button className="btn" type="submit"><Plus size={14} /></button>
        </form>
      </div>
    </div>
  );
}
