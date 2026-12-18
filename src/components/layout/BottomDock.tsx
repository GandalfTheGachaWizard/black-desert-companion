import { useState } from "react";
import { Zap, Trophy, Bell } from "lucide-react";
import { useProfile, currentEnergy } from "@/store/profile";
import { useAlerts } from "@/store/alerts";
import { useNow } from "@/lib/hooks";
import { Bar, Modal, Stepper } from "@/components/ui";
import { BlackSpiritDrawer } from "./BlackSpiritDrawer";

export function BottomDock() {
  useNow(30_000);
  const p = useProfile();
  const e = currentEnergy(p.energy);
  const unread = useAlerts((s) => s.items.filter((i) => !i.read).length);
  const [edit, setEdit] = useState<"energy" | "cp" | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [draft, setDraft] = useState({ cur: 0, max: 0, rate: 3 });

  const open = (k: "energy" | "cp") => {
    setDraft(k === "energy" ? { cur: e.current, max: e.max, rate: e.minutesPerPoint } : { cur: p.cp.current, max: p.cp.max, rate: 0 });
    setEdit(k);
  };
  const save = () => {
    if (edit === "energy") {
      p.setEnergy(draft.cur, draft.max);
      p.setEnergyRate(draft.rate);
    } else if (edit === "cp") p.setCp(draft.cur, draft.max);
    setEdit(null);
  };

  return (
    <div className="space-y-3 border-t border-line p-3.5 max-[1150px]:px-1.5">
      <button type="button" className="block w-full text-left max-[1150px]:hidden" onClick={() => open("energy")} title="Click to edit — energy regenerates automatically">
        <div className="mb-1 flex items-center gap-1.5 text-[12px] text-ink-2">
          <Zap size={13} className="text-gold" />Current Energy
          <span className="num ml-auto text-ink">{e.max ? `${e.current}/${e.max}` : "set"}</span>
        </div>
        <Bar value={e.current} max={e.max || 1} />
      </button>
      <button type="button" className="block w-full text-left max-[1150px]:hidden" onClick={() => open("cp")} title="Click to edit">
        <div className="mb-1 flex items-center gap-1.5 text-[12px] text-ink-2">
          <Trophy size={13} className="text-gold" />Contribution Points
          <span className="num ml-auto text-ink">{p.cp.max ? `${p.cp.current}/${p.cp.max}` : "set"}</span>
        </div>
        <Bar value={p.cp.current} max={p.cp.max || 1} tone="info" />
      </button>
      <button type="button" onClick={() => setDrawer(true)} title="Black Spirit" className="flex w-full items-center gap-2.5 rounded-md border border-line bg-elevated px-3 py-2 hover:border-gold/50 max-[1150px]:justify-center max-[1150px]:px-0">
        <BlackSpiritIcon />
        <span className="text-[13px] max-[1150px]:hidden">Black Spirit</span>
        <span className="relative ml-auto text-ink-2 max-[1150px]:hidden">
          <Bell size={16} />
          {unread > 0 && <span className="num absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-warn px-1 text-[10px] font-bold text-black">{unread}</span>}
        </span>
      </button>
      <BlackSpiritDrawer open={drawer} onClose={() => setDrawer(false)} />
      <Modal open={edit !== null} onClose={() => setEdit(null)} title={edit === "energy" ? "Energy" : "Contribution Points"} width="max-w-sm"
        footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn-gold" onClick={save}>Save</button></>}>
        <div className="grid grid-cols-[1fr_auto] items-center gap-3">
          <span className="text-ink-2">Current</span><Stepper value={draft.cur} onChange={(v) => setDraft({ ...draft, cur: v })} max={draft.max || 9999} width="w-16" />
          <span className="text-ink-2">Maximum</span><Stepper value={draft.max} onChange={(v) => setDraft({ ...draft, max: v })} width="w-16" />
          {edit === "energy" && <>
            <span className="text-ink-2">Regenerates 1 point every (min)</span>
            <Stepper value={draft.rate} onChange={(v) => setDraft({ ...draft, rate: v })} min={1} max={60} />
          </>}
        </div>
        {edit === "energy" && <p className="mt-3 text-[12px] text-ink-3">The bar fills itself over time at this rate, capped at the maximum. Online recovery is 1 point per 3 minutes by default; change it if you use a bed or other bonus.</p>}
      </Modal>
    </div>
  );
}

function BlackSpiritIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3c4.4 0 8 3.2 8 7.6 0 3-1.6 5-3.6 6.4.3 1.6 1.3 2.8 2.6 3.5-2.6.3-4.9-.6-6.4-2.1-.2 0-.4.1-.6.1-4.4 0-8-3.4-8-7.9S7.6 3 12 3Z" fill="#0b0d10" stroke="#C8A256" strokeWidth="1.2" />
      <circle cx="9.2" cy="10.2" r="1.5" fill="#E29D3B" /><circle cx="14.8" cy="10.2" r="1.5" fill="#E29D3B" />
    </svg>
  );
}
