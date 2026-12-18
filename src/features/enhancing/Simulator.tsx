import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Hammer, RotateCcw, Zap, Layers } from "lucide-react";
import { Card, Checkbox, Empty, Loading, NumberField, RemoteImg, Select, Stepper, cx } from "@/components/ui";
import { int, silver, timeFmt } from "@/lib/format";
import { garmothImg } from "@/features/character/garmoth";
import {
  chance, cumulative, defaultFsGain, expectedCost, failstackValue, GROUPS, MATERIAL_IDS, levelName, MATERIAL_ICONS, shortLevel, softcapFs, step, tap, tapChances, tapsForConfidence,
  type SimState,
} from "./math";
import { useEnhancing, type LogEntry } from "./store";
import { useGain, useMaterialPrices, useSelected } from "./data";
import { Gauge, ItemIcon, ItemPicker } from "./widgets";

export function Simulator() {
  const st = useEnhancing();
  const { item, groupId, n, accessory } = useSelected();
  const prices = useMaterialPrices();
  const gain = useGain(st.level, n);
  const [sim, setSim] = useState<SimState | null>(null); // live item state during a session (level can drop)
  const [session, setSession] = useState({ taps: 0, successes: 0, crons: 0, silver: 0, fsStart: st.fs, fromLevel: st.level });

  if (!item || groupId === null) return <Card><Loading label="Loading Garmoth item data…" /></Card>;
  const g = GROUPS[groupId];
  const lvl = Math.min(st.level, n - 1);
  const s = step(groupId, lvl)!;
  const base = s.chance / 100;
  const p = st.raw ? base : chance(groupId, lvl, st.fs);
  const cronCount = item.cron?.[String(lvl)] ?? 0;
  const pr = { material: (id: number) => prices.priceOf(id).price, cron: prices.byKey("cronStone").price, memoryFragment: prices.byKey("memoryFragment").price };
  const cost = expectedCost(groupId, lvl, st.fs, { gain, raw: st.raw, usePity: st.usePity, useCron: st.useCron, cron: item.cron, accessory }, pr);
  const fsValue = failstackValue(st.fs, (k) => prices.byKey(stackKey(k)).price);
  const ps = tapChances(groupId, lvl, st.fs, { gain, raw: st.raw, usePity: st.usePity, max: 400 });
  const n99 = tapsForConfidence(ps, 0.99) ?? 400;
  const curve = cumulative(ps).slice(0, Math.max(5, Math.min(400, n99 + 2))).map((v, i) => ({ n: i + 1, p: v * 100 }));
  const n50 = tapsForConfidence(ps, 0.5);

  const doTaps = (count: number) => {
    let cur: SimState = sim && sim.level >= 0 ? sim : { level: lvl, fs: st.fs, fails: 0, lost: false };
    if (cur.level !== lvl && !sim) cur = { level: lvl, fs: st.fs, fails: 0, lost: false };
    const entries: LogEntry[] = [];
    let { taps, successes, crons, silver: spent } = session;
    let owned = { ...st.owned };
    for (let i = 0; i < count; i++) {
      if (cur.lost || cur.level >= n) break;
      const stp = step(groupId, cur.level)!;
      const gn = useEnhancing.getState().gains[`${n}:${cur.level}`] ?? defaultFsGain(cur.level, n);
      const { st: next, r } = tap(groupId, cur, { gain: gn, useCron: st.useCron, raw: st.raw, cron: item.cron, accessory });
      taps++;
      if (r.success) successes++;
      crons += r.cronsUsed;
      const matSilver = stp.material.id ? stp.material.amount * pr.material(stp.material.id) : 0;
      spent += matSilver + r.cronsUsed * pr.cron + r.durability * pr.memoryFragment;
      owned = { ...owned, cron: Math.max(0, owned.cron - r.cronsUsed), memoryFragment: Math.max(0, owned.memoryFragment - r.durability) };
      entries.push({ ...r, at: Date.now(), itemId: item.id, name: item.name, levels: n, costSoFar: spent });
      cur = next;
      if (count > 1 && r.success) break; // bulk: stop at the first success like a real session
    }
    st.pushLog(entries);
    st.set({ fs: cur.fs, level: Math.min(cur.level, n - 1), owned });
    setSim(cur);
    setSession({ ...session, taps, successes, crons, silver: spent });
  };
  const endSession = () => {
    if (session.taps) {
      st.pushSession({ at: Date.now(), itemId: item.id, name: item.name, levels: n, fromLevel: session.fromLevel, toLevel: sim?.level ?? lvl, taps: session.taps, successes: session.successes, crons: session.crons, fsStart: session.fsStart, fsEnd: st.fs, silver: session.silver, bulk: false });
    }
    setSim(null);
    setSession({ taps: 0, successes: 0, crons: 0, silver: 0, fsStart: st.fs, fromLevel: st.level });
  };
  const bulk = () => {
    // 100 independent clicks from the current setup (fixed FS) — success rate vs expectation
    const rng = Math.random;
    let wins = 0, fsRun = st.fs, crons = 0;
    for (let i = 0; i < 100; i++) {
      const { r } = tap(groupId, { level: lvl, fs: fsRun, fails: 0, lost: false }, { gain, useCron: st.useCron, raw: st.raw, cron: item.cron, accessory, rng });
      if (r.success) wins++; else crons += r.cronsUsed;
    }
    st.pushSession({ at: Date.now(), itemId: item.id, name: item.name, levels: n, fromLevel: lvl, toLevel: lvl + 1, taps: 100, successes: wins, crons, fsStart: st.fs, fsEnd: st.fs, silver: 0, bulk: true });
    st.pushLog([{ success: wins > 0, roll: wins / 100, chance: p, from: lvl, to: lvl, fsBefore: st.fs, fsAfter: st.fs, cronsUsed: crons, durability: 0, downgraded: false, destroyed: false, pity: false, at: Date.now(), itemId: item.id, name: `Bulk ×100: ${wins} successes (expected ${(p * 100).toFixed(1)})`, levels: n, costSoFar: 0 }]);
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[320px_minmax(0,1fr)_300px] gap-4 max-[1400px]:grid-cols-[290px_minmax(0,1fr)_260px]">
      {/* LEFT: forge */}
      <Card title="Enhancement Forge" className="min-h-0" bodyClass="space-y-3 overflow-auto">
        <ItemPicker value={st.itemId} onChange={(id) => { st.set({ itemId: id, level: 0 }); setSim(null); }} />
        <div className="flex items-center gap-2">
          <ItemIcon item={item} size={40} label={shortLevel(lvl, n).replace("+0", "")} />
          <Select className="h-8 min-w-0 flex-1" value={String(lvl)} onChange={(v) => { st.set({ level: Number(v) }); setSim(null); }}
            options={g.data.map((_, i) => ({ id: String(i), label: `${levelName(i, n)} → ${levelName(i + 1, n)}` }))} />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px] text-ink-2"><span>Failstack</span><span className="text-ink-3">softcap {softcapFs(groupId, lvl) || "—"}</span></div>
          <div className="flex items-center gap-2">
            <Stepper value={st.fs} min={0} max={500} onChange={(v) => st.set({ fs: v })} width="w-16" />
            <button type="button" className="btn h-8 px-2 text-[12px]" title="Valks' Cry: +10 failstacks (uses one if you own any)"
              onClick={() => st.set({ fs: st.fs + 10, owned: { ...st.owned, valksCry: Math.max(0, st.owned.valksCry - 1) } })}>
              <RemoteImg src="https://assets.garmoth.com/img/new_icon/09_cash/00017643.webp" className="size-5" /><span className="whitespace-nowrap">Valks +10</span>
            </button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Checkbox checked={st.useCron} onChange={(v) => st.set({ useCron: v })}
            label={<>Use Cron Stones {cronCount ? <span className="text-ink-3">({int(cronCount)} per fail)</span> : <span className="text-ink-3">(no downgrade here)</span>}</>} />
          <Checkbox checked={st.raw} onChange={(v) => st.set({ raw: v })} label={<span title="Tap at the base chance, ignoring failstacks">Raw tap (no failstack)</span>} />
          <Checkbox checked={st.usePity} onChange={(v) => st.set({ usePity: v })} label={<>Pity {s.pity ? <span className="text-ink-3">(guaranteed after {s.pity} fails)</span> : <span className="text-ink-3">(none at this level)</span>}</>} />
        </div>
        <Gauge base={base} total={p} />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-gold col-span-2 h-10 text-[14px]" disabled={!!sim?.lost} onClick={() => doTaps(1)}><Hammer size={16} />TAP ITEM</button>
          <button type="button" className="btn" onClick={() => { st.set({ fs: 0 }); }}><RotateCcw size={14} />Reset FS</button>
          <button type="button" className="btn" onClick={bulk} title="100 taps at the current setup, each independent"><Zap size={14} />Bulk ×100</button>
        </div>
        {sim && (
          <div className="rounded-md border border-line bg-frame/60 p-2 text-[12px]">
            <div className="flex justify-between"><span className="text-ink-2">Session</span><button type="button" className="text-gold hover:text-gold-hi" onClick={endSession}>Save & reset</button></div>
            <div className="num mt-1 text-ink">{session.taps} taps · {session.successes} success · {int(session.crons)} crons · {silver(session.silver)}</div>
            {sim.lost && <div className="mt-1 text-bad">The accessory was destroyed.</div>}
          </div>
        )}
      </Card>

      {/* CENTER */}
      <div className="flex min-h-0 flex-col gap-4 overflow-auto pr-1">
        <div className="grid shrink-0 grid-cols-3 gap-3">
          <Card hero bodyClass="p-3">
            <div className="text-[11.5px] text-ink-2">Average clicks to success</div>
            <div className="num title-display text-[26px] font-semibold text-gold-hi">{Number.isFinite(cost.taps) ? cost.taps.toFixed(2) : "∞"}</div>
            <div className="text-[11px] text-ink-3">{n50 ? `50% by ${n50} · 99% by ${n99 >= 400 ? "400+" : n99}` : "—"} (FS +{gain}/fail)</div>
          </Card>
          <Card hero bodyClass="p-3">
            <div className="text-[11.5px] text-ink-2">Estimated total cost</div>
            <div className="num title-display text-[26px] font-semibold text-gold-hi">{silver(cost.total)}</div>
            <div className="truncate text-[11px] text-ink-3" title={`${int(cost.crons)} crons · materials ${silver(cost.materials)} · repair ${silver(cost.repair)}`}>
              {int(cost.crons)} crons ({silver(cost.cronSilver)}) · mats {silver(cost.materials)}
            </div>
          </Card>
          <Card hero bodyClass="p-3">
            <div className="text-[11.5px] text-ink-2">Estimated failstack value</div>
            <div className="num title-display text-[26px] font-semibold text-gold-hi">{fsValue ? silver(fsValue.silver) : "—"}</div>
            <div className="truncate text-[11px] text-ink-3">{fsValue ? `${fsValue.uses}× ${stackName(fsValue.item, prices.names)} from 100` : st.fs <= 100 ? "below Garmoth's 100+ stacking tables" : "no price for stacking items"}</div>
          </Card>
        </div>
        <Card title="Success probability" className="shrink-0" actions={<span className="text-[11px] text-ink-3">P(success within n taps)</span>} bodyClass="p-3">
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curve} margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#2A2F3B" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="n" tick={{ fill: "#646C7B", fontSize: 10 }} stroke="#2A2F3B" minTickGap={20} />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: "#646C7B", fontSize: 10 }} stroke="#2A2F3B" width={40} />
                <Tooltip contentStyle={{ background: "#1D212B", border: "1px solid #2A2F3B", borderRadius: 6, fontSize: 12 }} labelFormatter={(n) => `${n} taps`} formatter={(v) => [`${Number(v).toFixed(2)}%`, "Success"]} />
                <ReferenceLine y={50} stroke="#646C7B" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="p" stroke="#C8A256" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title={`${g.name} · enhancement table`} className="shrink-0" actions={<span className="text-[11px] text-ink-3">Garmoth data</span>} bodyClass="p-0">
          <div className="max-h-[320px] overflow-auto">
            <table className="tbl">
              <thead><tr><th>Attempt</th><th className="text-right">Base</th><th className="text-right">Softcap</th><th className="text-right">@ {st.fs} FS</th><th className="text-right">Pity</th><th>Material</th><th className="text-right">Dura</th><th className="text-right">Crons</th></tr></thead>
              <tbody>
                {g.data.map((d, i) => (
                  <tr key={i} className={cx("cursor-pointer", i === lvl && "sel")} onClick={() => { st.set({ level: i }); setSim(null); }}>
                    <td className="whitespace-nowrap">{shortLevel(i, n)} → {shortLevel(i + 1, n)}</td>
                    <td className="num text-right">{d.chance}%</td>
                    <td className="num text-right text-ink-2">{softcapFs(groupId, i) || "—"}</td>
                    <td className="num text-right text-gold-hi">{(chance(groupId, i, st.fs) * 100).toFixed(2)}%</td>
                    <td className="num text-right text-ink-2">{d.pity ?? "—"}</td>
                    <td title={d.material.id ? prices.names[d.material.id] ?? `#${d.material.id}` : "Copy of the item itself"}>
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        {d.material.id && <RemoteImg src={MATERIAL_ICONS[d.material.id] ? garmothImg(MATERIAL_ICONS[d.material.id].img + ".webp") : null} className="size-5 shrink-0 rounded" />}
                        <span className="text-[12px] text-ink-2">{d.material.amount}×</span>
                      </div>
                    </td>
                    <td className="num text-right text-ink-2">{d.material.durability}</td>
                    <td className="num text-right text-ink-2">{item.cron?.[String(i)] ? int(item.cron[String(i)]) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* RIGHT */}
      <div className="flex min-h-0 flex-col gap-4">
        <Card title="Materials owned" className="shrink-0" bodyClass="grid grid-cols-2 gap-2 p-3">
          {([["cron", "Cron Stones"], ["memoryFragment", "Memory Fragments"], ["valksCry", "Valks' Cry"], ["adviceOfValks", "Advice of Valks"]] as const).map(([k, l]) => (
            <label key={k} className="text-[11.5px] text-ink-2">{l}
              <NumberField className="mt-1 w-full" placeholder="0" value={st.owned[k]} onChange={(v) => st.set({ owned: { ...st.owned, [k]: Math.max(0, Math.round(v)) } })} />
            </label>
          ))}
          <div className="col-span-2 text-[11px] text-ink-3">Cron {silver(pr.cron)} ({prices.byKey("cronStone").source}) · Memory Fragment {silver(pr.memoryFragment)} ({prices.byKey("memoryFragment").source})</div>
        </Card>
        <Card title="Tap log" className="min-h-0 flex-1" actions={st.log.length > 0 && <button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => st.set({ log: [] })}>Clear</button>} bodyClass="overflow-auto p-2">
          {!st.log.length ? <Empty title="No taps yet" icon={<Layers size={22} />}>Press TAP ITEM to simulate a tap with your failstack.</Empty> : (
            <div className="space-y-0.5 font-mono text-[11.5px]">
              {st.log.map((e, i) => (
                <div key={i} className="flex gap-2 rounded px-1.5 py-0.5 hover:bg-elevated">
                  <span className="text-ink-3">{timeFmt(new Date(e.at))}</span>
                  <span className={e.success ? "text-good" : e.destroyed ? "text-bad" : "text-warn"}>{e.success ? "[SUCCESS]" : e.destroyed ? "[DESTROYED]" : "[FAIL]"}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-2" title={e.name}>
                    {e.name.startsWith("Bulk") ? e.name : <>{shortLevel(e.from, e.levels)}→{shortLevel(e.to, e.levels)} · {(e.chance * 100).toFixed(1)}% · FS {e.fsBefore}{e.cronsUsed ? ` · ${e.cronsUsed}c` : ""}{e.pity ? " · pity" : ""}{e.downgraded ? " · ↓" : ""}</>}
                  </span>
                  {e.costSoFar > 0 && <span className="num text-ink-3">{silver(e.costSoFar)}</span>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Garmoth stacking-table key → material id key (the "hunger" table is Origin of Dark Hunger). */
export const stackKey = (k: string) => (k === "hunger" ? "origin" : k);
export const stackName = (k: string, names: Record<number, string>) => {
  const id = MATERIAL_IDS[stackKey(k)];
  return (id && names[id]) || `${k[0].toUpperCase()}${k.slice(1)} stack`;
};
