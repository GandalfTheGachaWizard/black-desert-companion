import { useMemo } from "react";
import { Check, Trash2, X } from "lucide-react";
import { Card, Empty, Loading, NumberField, RemoteImg, Select, Stepper, cx } from "@/components/ui";
import { dateFmt, int, pct, silver, timeFmt } from "@/lib/format";
import { STAT_LABEL } from "@/features/character/statLabels";
import {
  CAPHRAS, CAPHRAS_NAMES, caphrasGain, caphrasNeeded, chance, defaultFsGain, expectedTaps, GROUPS, historyStats, levelName, MATERIAL_IDS,
  shortLevel, softcapFs, stackBuild, STACK_TABLES,
} from "./math";
import { useEnhancing } from "./store";
import { useMaterialPrices, useSelected } from "./data";
import { ItemPicker } from "./widgets";
import { stackKey, stackName } from "./Simulator";

// ------------------------------------------------------------------ Failstack planner
export function Planner() {
  const st = useEnhancing();
  const { item, groupId, n, accessory } = useSelected();
  const prices = useMaterialPrices();
  if (!item || groupId === null) return <Card><Loading label="Loading Garmoth item data…" /></Card>;
  const g = GROUPS[groupId];
  const table = STACK_TABLES[st.stackItem] ?? STACK_TABLES.hunger;
  const from = 100, to = Math.max(101, st.plannerTarget > 100 ? st.plannerTarget : 200);
  const build = stackBuild(table.stacks, from, to);
  const sp = prices.byKey(stackKey(st.stackItem));
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_380px] gap-4 max-[1400px]:grid-cols-[minmax(0,1fr)_330px]">
      <Card title="Failstack planner" className="min-h-0" actions={<div className="w-72"><ItemPicker value={st.itemId} onChange={(id) => st.set({ itemId: id, level: 0 })} /></div>} bodyClass="overflow-auto p-0">
        <table className="tbl">
          <thead><tr><th>Attempt</th><th className="text-right">Base</th><th className="text-right">Softcap FS</th><th className="text-right">Chance @ softcap</th><th className="text-right">FS gain / fail</th><th className="text-right">Avg taps @ softcap</th><th className="text-right">Crons / fail</th></tr></thead>
          <tbody>
            {g.data.map((d, i) => {
              const sc = softcapFs(groupId, i);
              const key = `${n}:${i}`;
              const gain = st.gains[key] ?? defaultFsGain(i, n);
              const taps = expectedTaps(groupId, i, sc, { gain, usePity: st.usePity });
              return (
                <tr key={i}>
                  <td className="whitespace-nowrap">{levelName(i, n)} → {levelName(i + 1, n)}</td>
                  <td className="num text-right">{d.chance}%</td>
                  <td className="num text-right font-semibold text-gold-hi">{sc || "—"}</td>
                  <td className="num text-right">{(chance(groupId, i, sc) * 100).toFixed(2)}%</td>
                  <td className="text-right"><div className="inline-flex"><Stepper value={gain} min={0} max={20} width="w-10" onChange={(v) => st.set({ gains: { ...st.gains, [key]: v } })} /></div></td>
                  <td className="num text-right">{Number.isFinite(taps) ? taps.toFixed(2) : "∞"}</td>
                  <td className="num text-right text-ink-2">{item.cron?.[String(i)] ? int(item.cron[String(i)]) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="px-4 py-2 text-[11px] text-ink-3">
          Softcap: Garmoth's formula — beyond it each failstack adds base/50 instead of base/10. FS gain defaults: +1 up to +15 (Pearl Abyss guide), +2…+6 for PRI…PEN
          {accessory ? " (accessories: PRI +2 … PEN +6)" : ""}; edit them if your server differs.
        </div>
      </Card>
      <div className="flex min-h-0 flex-col gap-4 overflow-auto">
        <Card title="Build a high stack" bodyClass="space-y-3 p-3">
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(STACK_TABLES).map((k) => (
              <button key={k} type="button" onClick={() => st.set({ stackItem: k })} className={cx("pill pl-1", st.stackItem === k && "pill-on")}>
                <RemoteImg src={STACK_TABLES[k].icon} className="size-5 rounded" />{stackName(k, prices.names).replace(" Origin of Dark Hunger", "")}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[12.5px] text-ink-2">Target failstack
            <Stepper className="ml-auto" value={to} min={101} max={400} onChange={(v) => st.set({ plannerTarget: v })} width="w-16" />
          </label>
          <div className="grid grid-cols-2 gap-2 text-[12px]">
            <div><div className="text-ink-3">Uses from 100 FS</div><div className="num text-[18px] font-semibold">{build.reached >= to ? build.uses : "—"}</div></div>
            <div><div className="text-ink-3">Cost</div><div className="num text-[18px] font-semibold text-gold-hi">{build.reached >= to && sp.price ? silver(build.uses * sp.price) : "—"}</div></div>
          </div>
          <div className="text-[11px] text-ink-3">{build.reached < to ? `This item stops at ${build.reached} FS.` : `Reaches ${build.reached} FS.`} Price {sp.price ? silver(sp.price) : "unknown"} ({sp.source}).</div>
          <div className="max-h-64 overflow-auto rounded border border-line">
            <table className="tbl text-[12px]">
              <thead><tr><th>FS range</th><th className="text-right">+FS per use</th></tr></thead>
              <tbody>{table.stacks.map(([a, b, gn]) => <tr key={a}><td className="num">{a}–{b}</td><td className="num text-right">+{gn}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="text-[11px] text-ink-3">Tables from Garmoth's failstack optimizer.</div>
        </Card>
      </div>
    </div>
  );
}

const titleCase = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

// ------------------------------------------------------------------ Caphras calculator
export function Caphras() {
  const st = useEnhancing();
  const prices = useMaterialPrices();
  const [lv, famKey] = st.caphras.family.split(":");
  const fam = CAPHRAS[lv]?.[famKey];
  const options = Object.entries(CAPHRAS).flatMap(([l, fams]) => Object.keys(fams).map((k) => ({ id: `${l}:${k}`, label: `${l === "20" ? "PEN" : l === "19" ? "TET" : "TRI"} ${titleCase(CAPHRAS_NAMES[k] ?? k)}` })));
  const caph = prices.priceOf(MATERIAL_IDS.caphras ?? 721003);
  if (!fam) return <Empty title="Pick an item family" />;
  const from = Math.min(st.caphras.from, 20), to = Math.max(from, Math.min(st.caphras.to, 20));
  const need = caphrasNeeded(fam, from, to);
  const fromDust = Math.floor(st.caphras.dust / 5);
  const buy = Math.max(0, need - st.caphras.owned - fromDust);
  const gain = caphrasGain(fam, from, to);
  const set = (p: Partial<typeof st.caphras>) => st.set({ caphras: { ...st.caphras, ...p } });
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[360px_minmax(0,1fr)] gap-4">
      <Card title="Caphras calculator" bodyClass="space-y-3">
        <label className="block text-[12px] text-ink-2">Item<Select className="mt-1 w-full" value={st.caphras.family} onChange={(v) => set({ family: v })} options={options} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[12px] text-ink-2">Current level<div className="mt-1"><Stepper value={from} min={0} max={20} onChange={(v) => set({ from: v })} /></div></label>
          <label className="text-[12px] text-ink-2">Target level<div className="mt-1"><Stepper value={to} min={0} max={20} onChange={(v) => set({ to: v })} /></div></label>
          <label className="text-[12px] text-ink-2">Caphras owned<NumberField className="mt-1 w-full" placeholder="0" value={st.caphras.owned} onChange={(v) => set({ owned: Math.max(0, Math.round(v)) })} /></label>
          <label className="text-[12px] text-ink-2" title="Garmoth counts 5 Ancient Spirit Dust as 1 Caphras Stone">Ancient Spirit Dust<NumberField className="mt-1 w-full" placeholder="0" value={st.caphras.dust} onChange={(v) => set({ dust: Math.max(0, Math.round(v)) })} /></label>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-md border border-line bg-frame/60 p-3">
          <div><div className="text-[11.5px] text-ink-2">Caphras needed</div><div className="num title-display text-[24px] font-semibold text-gold-hi">{int(need)}</div></div>
          <div><div className="text-[11.5px] text-ink-2">To buy</div><div className="num title-display text-[24px] font-semibold">{int(buy)}</div></div>
          <div className="col-span-2"><div className="text-[11.5px] text-ink-2">Cost at {silver(caph.price)} each ({caph.source})</div><div className="num text-[20px] font-semibold text-gold-hi">{silver(buy * caph.price)}</div></div>
        </div>
      </Card>
      <Card title={`${options.find((o) => o.id === st.caphras.family)?.label} · per level`} className="min-h-0" bodyClass="overflow-auto p-0">
        <div className="flex flex-wrap gap-2 px-4 py-3">
          {Object.entries(gain).map(([k, v]) => <span key={k} className="rounded-full border border-good/40 bg-good/10 px-2.5 py-0.5 text-[12px] text-good">+{v} {STAT_LABEL(k)}</span>)}
          {!Object.keys(gain).length && <span className="text-[12px] text-ink-3">Pick a higher target level to see the stat gain.</span>}
        </div>
        <table className="tbl">
          <thead><tr><th>Level</th><th className="text-right">Caphras</th><th className="text-right">Cumulative</th>{Object.keys(fam.stats[20] ?? {}).filter((k) => fam.stats[20][k]).map((k) => <th key={k} className="text-right">{k.toUpperCase()}</th>)}</tr></thead>
          <tbody>
            {fam.caphras.map((c, i) => i === 0 ? null : (
              <tr key={i} className={cx(i > from && i <= to && "sel")}>
                <td>C{i}</td><td className="num text-right">{int(c)}</td><td className="num text-right text-ink-2">{int(caphrasNeeded(fam, 0, i))}</td>
                {Object.keys(fam.stats[20] ?? {}).filter((k) => fam.stats[20][k]).map((k) => <td key={k} className="num text-right">{fam.stats[i]?.[k] ?? 0}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-4 py-2 text-[11px] text-ink-3">Data: Garmoth caphras calculator. Caphras price: arsha.io (Caphras Stone 721003).</div>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ Cron cost estimator
export function CronCost() {
  const st = useEnhancing();
  const { item, groupId, n, accessory } = useSelected();
  const prices = useMaterialPrices();
  if (!item || groupId === null) return <Card><Loading label="Loading Garmoth item data…" /></Card>;
  const from = Math.min(st.cronPlan.from, n - 1), to = Math.max(from + 1, Math.min(st.cronPlan.to, n));
  const cronP = prices.byKey("cronStone");
  const rows = [];
  let crons = 0, mats = 0, taps = 0;
  for (let l = from; l < to; l++) {
    const fs = st.cronPlan.fs[String(l)] ?? Math.min(st.fs, softcapFs(groupId, l) || st.fs);
    const gain = st.gains[`${n}:${l}`] ?? defaultFsGain(l, n);
    const t = expectedTaps(groupId, l, fs, { gain, usePity: st.usePity });
    const per = item.cron?.[String(l)] ?? 0;
    const c = Math.max(0, t - 1) * per;
    const s = GROUPS[groupId].data[l];
    const m = s.material.id ? t * s.material.amount * prices.priceOf(s.material.id).price : 0;
    crons += c; mats += m; taps += t;
    rows.push({ l, fs, t, per, c, m, p: chance(groupId, l, fs) });
  }
  const setPlan = (p: Partial<typeof st.cronPlan>) => st.set({ cronPlan: { ...st.cronPlan, ...p } });
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)] gap-4">
      <Card title="Cron cost estimator" bodyClass="space-y-3">
        <ItemPicker value={st.itemId} onChange={(id) => st.set({ itemId: id })} />
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[12px] text-ink-2">From<Select className="mt-1 w-full" value={String(from)} onChange={(v) => setPlan({ from: Number(v) })} options={Array.from({ length: n }, (_, i) => ({ id: String(i), label: levelName(i, n) }))} /></label>
          <label className="text-[12px] text-ink-2">To<Select className="mt-1 w-full" value={String(to)} onChange={(v) => setPlan({ to: Number(v) })} options={Array.from({ length: n }, (_, i) => ({ id: String(i + 1), label: levelName(i + 1, n) }))} /></label>
        </div>
        <div className="space-y-2 rounded-md border border-line bg-frame/60 p-3">
          <div><div className="text-[11.5px] text-ink-2">Expected Cron Stones</div><div className="num title-display text-[26px] font-semibold text-gold-hi">{int(crons)}</div></div>
          <div className="flex justify-between text-[12.5px]"><span className="text-ink-2">Cron silver ({silver(cronP.price)} each, {cronP.source})</span><span className="num">{silver(crons * cronP.price)}</span></div>
          <div className="flex justify-between text-[12.5px]"><span className="text-ink-2">Materials</span><span className="num">{silver(mats)}</span></div>
          <div className="flex justify-between border-t border-line pt-2 text-[13px] font-semibold"><span>Total</span><span className="num text-gold-hi">{silver(crons * cronP.price + mats)}</span></div>
          <div className="text-[11px] text-ink-3">{taps.toFixed(1)} taps in total. Assumes every failure is protected by crons (no downgrades{accessory ? " or lost accessories" : ""}).</div>
        </div>
      </Card>
      <Card title="Per level" className="min-h-0" bodyClass="overflow-auto p-0">
        <table className="tbl">
          <thead><tr><th>Attempt</th><th className="text-right">Failstack</th><th className="text-right">Chance</th><th className="text-right">Avg taps</th><th className="text-right">Crons / fail</th><th className="text-right">Exp. crons</th><th className="text-right">Materials</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.l}>
                <td className="whitespace-nowrap">{shortLevel(r.l, n)} → {shortLevel(r.l + 1, n)}</td>
                <td className="text-right"><div className="inline-flex"><Stepper value={r.fs} min={0} max={500} width="w-12" onChange={(v) => setPlan({ fs: { ...st.cronPlan.fs, [String(r.l)]: v } })} /></div></td>
                <td className="num text-right">{(r.p * 100).toFixed(2)}%</td>
                <td className="num text-right">{Number.isFinite(r.t) ? r.t.toFixed(2) : "∞"}</td>
                <td className="num text-right text-ink-2">{r.per ? int(r.per) : "—"}</td>
                <td className="num text-right text-gold-hi">{int(r.c)}</td>
                <td className="num text-right text-ink-2">{silver(r.m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-4 py-2 text-[11px] text-ink-3">Cron counts per level: Garmoth item table. Failstacks start at your simulator failstack ({st.fs}); set the stack you plan to use for each level.</div>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ History
export function History() {
  const st = useEnhancing();
  const { item, groupId, n } = useSelected();
  const stats = useMemo(() => historyStats(st.realTaps), [st.realTaps]);
  const log = (success: boolean) => {
    if (!item || groupId === null) return;
    st.set({ realTaps: [{ at: Date.now(), itemId: item.id, name: item.name, level: st.level, fs: st.fs, success, expected: chance(groupId, st.level, st.fs) }, ...st.realTaps].slice(0, 2000) });
  };
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
      <div className="flex min-h-0 flex-col gap-4">
        <Card title="Log a real tap" className="shrink-0" bodyClass="space-y-3 p-3">
          <ItemPicker value={st.itemId} onChange={(id) => st.set({ itemId: id, level: 0 })} />
          {item && groupId !== null && (
            <div className="flex flex-wrap items-end gap-3">
              <label className="block text-[12px] text-ink-2">Attempt<Select className="mt-1 w-44" value={String(Math.min(st.level, n - 1))} onChange={(v) => st.set({ level: Number(v) })} options={GROUPS[groupId].data.map((_, i) => ({ id: String(i), label: `${shortLevel(i, n)} → ${shortLevel(i + 1, n)}` }))} /></label>
              <label className="text-[12px] text-ink-2">Failstack<div className="mt-1"><Stepper value={st.fs} min={0} max={500} width="w-14" onChange={(v) => st.set({ fs: v })} /></div></label>
              <div className="text-[12px] text-ink-2">Chance<div className="num mt-1.5 text-[15px] font-semibold text-gold-hi">{(chance(groupId, st.level, st.fs) * 100).toFixed(2)}%</div></div>
              <div className="ml-auto flex gap-2">
                <button type="button" className="btn border-good/50 text-good" onClick={() => log(true)}><Check size={14} />Success</button>
                <button type="button" className="btn border-bad/50 text-bad" onClick={() => log(false)}><X size={14} />Fail</button>
              </div>
            </div>
          )}
        </Card>
        <Card title="Your luck" className="shrink-0" bodyClass="grid grid-cols-4 gap-3 p-3">
          <div><div className="text-[11.5px] text-ink-2">Real taps</div><div className="num text-[22px] font-semibold">{stats.n}</div></div>
          <div><div className="text-[11.5px] text-ink-2">Successes</div><div className="num text-[22px] font-semibold">{stats.wins}</div></div>
          <div><div className="text-[11.5px] text-ink-2">Expected</div><div className="num text-[22px] font-semibold">{stats.expected.toFixed(1)}</div></div>
          <div><div className="text-[11.5px] text-ink-2">Luck</div><div className={cx("num text-[22px] font-semibold", stats.luck >= 1 ? "text-good" : stats.n ? "text-bad" : "")}>{stats.n ? pct((stats.luck - 1) * 100, 0) : "—"}</div></div>
        </Card>
        <Card title="Real taps" className="min-h-0 flex-1" bodyClass="overflow-auto p-0">
          {!st.realTaps.length ? <Empty title="No real taps logged">Pick the item, attempt and failstack you used in game, then press Success or Fail.</Empty> : (
            <table className="tbl text-[12.5px]">
              <thead><tr><th>When</th><th>Item</th><th>Attempt</th><th className="text-right">FS</th><th className="text-right">Chance</th><th>Result</th><th /></tr></thead>
              <tbody>
                {st.realTaps.map((t, i) => (
                  <tr key={t.at + ":" + i}>
                    <td className="whitespace-nowrap text-ink-3">{dateFmt(new Date(t.at))} {timeFmt(new Date(t.at))}</td>
                    <td className="max-w-[160px] truncate">{t.name}</td>
                    <td>{t.level}→{t.level + 1}</td>
                    <td className="num text-right">{t.fs}</td>
                    <td className="num text-right">{(t.expected * 100).toFixed(1)}%</td>
                    <td className={t.success ? "text-good" : "text-bad"}>{t.success ? "Success" : "Fail"}</td>
                    <td><button type="button" className="btn-ghost h-6 px-1 hover:text-bad" onClick={() => st.set({ realTaps: st.realTaps.filter((_, j) => j !== i) })}><Trash2 size={12} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
      <Card title="Simulated sessions" className="min-h-0" actions={st.sessions.length > 0 && <button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => st.set({ sessions: [] })}>Clear</button>} bodyClass="overflow-auto p-0">
        {!st.sessions.length ? <Empty title="No sessions yet">Simulator sessions (Save & reset) and Bulk ×100 runs are kept here.</Empty> : (
          <table className="tbl text-[12.5px]">
            <thead><tr><th>When</th><th>Item</th><th>Levels</th><th className="text-right">Taps</th><th className="text-right">Wins</th><th className="text-right">Crons</th><th className="text-right">Silver</th></tr></thead>
            <tbody>
              {st.sessions.map((s, i) => (
                <tr key={s.at + ":" + i}>
                  <td className="whitespace-nowrap text-ink-3">{dateFmt(new Date(s.at))} {timeFmt(new Date(s.at))}</td>
                  <td className="max-w-[170px] truncate">{s.bulk && <span className="mr-1 text-info">Bulk</span>}{s.name}</td>
                  <td className="whitespace-nowrap">{shortLevel(s.fromLevel, s.levels)} → {shortLevel(s.toLevel, s.levels)}</td>
                  <td className="num text-right">{s.taps}</td>
                  <td className="num text-right">{s.successes}</td>
                  <td className="num text-right">{int(s.crons)}</td>
                  <td className="num text-right">{s.silver ? silver(s.silver) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

