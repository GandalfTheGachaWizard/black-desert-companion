import { useMemo, useState } from "react";
import { Bar as RBar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Pause, Play, Square, Trash2, RotateCcw } from "lucide-react";
import { Card, Checkbox, Empty, NumberField, RemoteImg, Select, Stat } from "@/components/ui";
import { garmothImg } from "@/features/character/garmoth";
import { dateFmt, duration, int, silver, timeFmt } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { useGrind } from "./store";
import { useGrindData, usePriceOf, useSpotRows } from "./data";
import { elapsed, lootSilver, pause, perHour, perSpotAverages, resume, type HistoryEntry } from "./logic";

export function Tracker() {
  const st = useGrind();
  const data = useGrindData((s) => s.data);
  const { byId, keep } = useSpotRows();
  const priceOf = usePriceOf();
  const now = useNow(1000);
  const spots = useMemo(() => Object.values(data.spots).filter((s) => s.mode === 0).sort((a, b) => a.name.localeCompare(b.name)), [data.spots]);
  const spotId = st.running?.spotId ?? st.activeSpot ?? st.selected ?? spots[0]?.id ?? null;
  const spot = spotId !== null ? data.spots[String(spotId)] : undefined;
  const community = spotId !== null ? byId.get(spotId) : undefined;
  const rates = useMemo(() => new Map(community?.items.map((i) => [i.key, i.rate]) ?? []), [community]);
  const ms = elapsed(st.running, now);
  const total = lootSilver(st.counts, priceOf, keep);
  const hr = perHour(total, ms);
  const keys = useMemo(() => {
    const k = [...(spot?.drops ?? [])];
    for (const key of Object.keys(st.counts)) if (!k.includes(key)) k.push(key);
    return k.filter((x) => data.drops[x]);
  }, [spot, st.counts, data.drops]);

  const start = () => st.set({ running: { spotId: spotId!, startedAt: Date.now(), pausedAt: null, pausedMs: 0 }, activeSpot: spotId });
  const stop = () => {
    if (!st.running) return;
    if (ms > 0 || total > 0) {
      const e: HistoryEntry = {
        id: crypto.randomUUID(), at: st.running.startedAt, spotId: st.running.spotId, spotName: data.spots[String(st.running.spotId)]?.name ?? `Spot ${st.running.spotId}`,
        ms, silver: total, counts: st.counts, agris: st.agris, lootScroll: st.lootScroll, note: "",
      };
      st.set({ history: [e, ...st.history].slice(0, 1000), running: null, counts: {} });
    } else st.set({ running: null });
  };
  const setCount = (k: string, v: number) => st.set({ counts: { ...st.counts, [k]: Math.max(0, Math.round(v)) } });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto pr-1">
      <Card hero className="shrink-0" bodyClass="flex flex-wrap items-center gap-3 p-3">
        <label className="text-[12px] text-ink-2">Spot
          <Select className="ml-2 w-72" value={String(spotId ?? "")} onChange={(v) => !st.running && st.set({ activeSpot: Number(v), counts: {} })}
            options={spots.map((s) => ({ id: String(s.id), label: s.name }))} />
        </label>
        {st.running && <span className="text-[11px] text-ink-3">(stop the session to change spot)</span>}
        <div className="num title-display ml-2 text-[28px] font-semibold text-gold-hi">{duration(ms)}</div>
        {!st.running && <button type="button" className="btn-gold h-9 px-4" disabled={spotId === null} onClick={start}><Play size={15} />Start</button>}
        {st.running && (st.running.pausedAt
          ? <button type="button" className="btn-gold h-9 px-4" onClick={() => st.set({ running: resume(st.running!) })}><Play size={15} />Resume</button>
          : <button type="button" className="btn h-9 px-4" onClick={() => st.set({ running: pause(st.running!) })}><Pause size={15} />Pause</button>)}
        {st.running && <button type="button" className="btn h-9 px-4" onClick={stop} title="Save the session to history"><Square size={14} />Stop & save</button>}
        <div className="ml-auto flex items-center gap-4">
          <Checkbox checked={st.agris} onChange={(v) => st.set({ agris: v })} label="Agris Fever" />
          <Checkbox checked={st.lootScroll} onChange={(v) => st.set({ lootScroll: v })} label="Loot Scroll" />
        </div>
      </Card>

      <div className="grid h-[420px] shrink-0 grid-cols-[minmax(0,1fr)_300px] gap-4">
        <Card title="Loot" className="min-h-0" actions={<button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => st.set({ counts: {} })}><RotateCcw size={12} />Clear</button>} bodyClass="overflow-auto p-0">
          {!spot ? <Empty title="Pick a spot" /> : (
            <table className="tbl text-[12.5px]">
              <thead><tr><th>Item</th><th className="text-right">Count</th><th className="text-right">Price</th><th className="text-right">Silver</th><th className="text-right" title="Garmoth community average, scaled to your session time">Expected</th></tr></thead>
              <tbody>
                {keys.map((k) => {
                  const d = data.drops[k];
                  const p = priceOf(k);
                  const n = st.counts[k] ?? 0;
                  const r = rates.get(k);
                  return (
                    <tr key={k}>
                      <td><div className="flex items-center gap-2"><RemoteImg src={garmothImg(d.img)} className="size-6 rounded" /><span className={d.trash ? "font-semibold" : undefined}>{d.name}</span>{p.taxed && <span className="text-[10.5px] text-ink-3">taxed</span>}</div></td>
                      <td className="text-right"><NumberField className="h-7 w-24 text-right" value={n} onChange={(v) => setCount(k, v)} placeholder="0" /></td>
                      <td className="num text-right text-ink-2">{silver(p.price)}</td>
                      <td className="num text-right text-gold-hi">{n ? silver(n * p.price * (p.taxed ? keep : 1)) : "–"}</td>
                      <td className="num text-right text-ink-3">{r && ms > 60_000 ? (r * ms / 3600_000).toFixed(r * ms / 3600_000 >= 10 ? 0 : 1) : r ? `${r >= 10 ? int(r) : r.toFixed(2)}/h` : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Session" bodyClass="space-y-3">
            <Stat big tone="gold" label="Total silver" value={silver(total)} sub="taxed items after market tax" />
            <Stat big label="Silver / hour" value={ms > 60_000 ? silver(hr) : "–"} sub={ms > 60_000 ? `over ${duration(ms, false)}` : "starts after 1 minute"} />
            <Stat label="Garmoth average here" value={community ? `${silver(community.silverHr)}/h` : "–"} sub={community ? `${int(community.sessions)} community sessions` : "no community data for this spot"} />
          </Card>
          <div className="text-[11px] text-ink-3">Agris / Loot Scroll are saved as tags on the session; no multipliers are applied. Prices: Garmoth's region prices.</div>
        </div>
      </div>

      <History />
    </div>
  );
}

function History() {
  const st = useGrind();
  const { byId } = useSpotRows();
  const [edit, setEdit] = useState<string | null>(null);
  const avgs = useMemo(() => perSpotAverages(st.history, new Map([...byId.values()].map((r) => [r.id, r.silverHr]))), [st.history, byId]);
  const upd = (id: string, p: Partial<HistoryEntry>) => st.set({ history: st.history.map((h) => (h.id === id ? { ...h, ...p } : h)) });
  return (
    <div className="grid min-h-[340px] shrink-0 grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-4">
      <Card title="Session history" className="min-h-0" bodyClass="max-h-[420px] overflow-auto p-0">
        {!st.history.length ? <Empty title="No sessions yet">Start a session, type in your loot, then Stop & save.</Empty> : (
          <table className="tbl text-[12.5px]">
            <thead><tr><th>When</th><th>Spot</th><th className="text-right">Time</th><th className="text-right">Silver</th><th className="text-right">/hr</th><th>Tags / note</th><th /></tr></thead>
            <tbody>
              {st.history.map((h) => (
                <tr key={h.id}>
                  <td className="whitespace-nowrap text-ink-3">{dateFmt(new Date(h.at))} {timeFmt(new Date(h.at))}</td>
                  <td className="max-w-[170px] truncate" title={h.spotName}>{h.spotName}</td>
                  <td className="num text-right">{edit === h.id ? <NumberField className="h-7 w-16 text-right" value={Math.round(h.ms / 60000)} onChange={(v) => upd(h.id, { ms: Math.max(1, v) * 60000 })} /> : duration(h.ms, false)}</td>
                  <td className="num text-right">{edit === h.id ? <NumberField className="h-7 w-24 text-right" value={h.silver} onChange={(v) => upd(h.id, { silver: Math.max(0, v) })} /> : silver(h.silver)}</td>
                  <td className="num text-right text-gold-hi">{silver(perHour(h.silver, h.ms))}</td>
                  <td className="max-w-[180px]">
                    {edit === h.id ? <input className="field h-7 w-full" defaultValue={h.note} onBlur={(e) => upd(h.id, { note: e.target.value })} placeholder="note" />
                      : <span className="truncate text-ink-2">{[h.agris && "Agris", h.lootScroll && "Loot Scroll", h.note].filter(Boolean).join(" · ") || "—"}</span>}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => setEdit(edit === h.id ? null : h.id)}>{edit === h.id ? "Done" : "Edit"}</button>
                    <button type="button" className="btn-ghost h-6 px-1 hover:text-bad" onClick={() => st.set({ history: st.history.filter((x) => x.id !== h.id) })} aria-label="delete"><Trash2 size={12} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Your silver / hour per spot" className="min-h-0" actions={<span className="text-[11px] text-ink-3">vs Garmoth community</span>} bodyClass="p-3">
        {!avgs.length ? <Empty title="No data yet">Saved sessions appear here, compared with Garmoth's community average.</Empty> : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={avgs.slice(0, 8).map((a) => ({ name: a.name.length > 18 ? a.name.slice(0, 17) + "…" : a.name, mine: a.mine, community: a.community ?? 0 }))} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#2A2F3B" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "#646C7B", fontSize: 10 }} stroke="#2A2F3B" interval={0} />
                <YAxis tickFormatter={(v) => silver(Number(v), 0)} tick={{ fill: "#646C7B", fontSize: 10 }} stroke="#2A2F3B" width={48} />
                <Tooltip contentStyle={{ background: "#1D212B", border: "1px solid #2A2F3B", borderRadius: 6, fontSize: 12 }} formatter={(v, n) => [`${silver(Number(v))}/h`, n === "mine" ? "You" : "Garmoth"]} />
                <Legend formatter={(v) => (v === "mine" ? "You" : "Garmoth community")} wrapperStyle={{ fontSize: 11 }} />
                <RBar dataKey="mine" fill="#C8A256" radius={[3, 3, 0, 0]} />
                <RBar dataKey="community" fill="#4b5568" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}