import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Card, Checkbox, Empty, Loading, NumberField, Pill, PillGroup, Select, Stepper, Toggle, cx } from "@/components/ui";
import { int, silver } from "@/lib/format";
import { openUrl } from "@/services/platform";
import { usePriceBook } from "./data";
import { gatherRotation, gatherValue, HEDGEHOG, type LifeData, type Minigame } from "./logic";
import { useLife } from "./store";
import { ItemLine, SortTh, sortBy, useTableSort } from "./widgets";

/** Gathering rotations (BDO Workshop community sessions) priced on the market: silver/hour at your mastery and buffs. */
export function Gathering({ d }: { d: LifeData }) {
  const st = useLife();
  const g = d.gathering;
  const s = st.gather;
  const set = (p: Partial<typeof s>) => st.set({ gather: { ...s, ...p } });
  const ids = useMemo(() => [...new Set(g.itemTypes.map((i) => i.item).filter((x): x is number => !!x))], [g]);
  const prices = usePriceBook(d, ids);
  const typeCat = useMemo(() => new Map(g.types.map((t) => [t.id, t.category])), [g]);
  const { sort, toggle } = useTableSort("gathering", { key: "total", desc: true });
  const typeName = useMemo(() => new Map(g.types.map((t) => [t.id, t.name])), [g]);
  const rows = useMemo(() => {
    if (!prices.pb) return [];
    const out = g.rotations
      .filter((r) => st.gatherCategory === null || typeCat.get(r.type) === st.gatherCategory)
      .map((r) => { const res = gatherRotation(r, g, s); return { res, ...gatherValue(res, g, prices.pb!) }; })
      .sort((a, b) => b.total - a.total);
    type R = (typeof out)[number];
    return sortBy<R>(out, [
      { id: "total", get: (r) => r.total },
      { id: "name", get: (r) => r.res.rotation.name, text: true },
      { id: "type", get: (r) => typeName.get(r.res.rotation.type) ?? null, text: true },
      { id: "gph", get: (r) => r.res.gph },
      { id: "sessions", get: (r) => r.res.rotation.sessions },
    ], sort);
  }, [g, s, prices.pb, st.gatherCategory, typeCat, typeName, sort]);
  const [sel, setSel] = useState<number | null>(null);
  const cur = rows.find((r) => r.res.rotation.id === sel) ?? rows[0] ?? null;
  const cats = [...g.categories].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Pill on={st.gatherCategory === null} onClick={() => st.set({ gatherCategory: null })}>All</Pill>
        {cats.map((c) => <Pill key={c.id} on={st.gatherCategory === c.id} onClick={() => st.set({ gatherCategory: c.id })}>{c.name}</Pill>)}
      </div>
      <Card bodyClass="flex flex-wrap items-center gap-x-5 gap-y-2 p-3 text-[12.5px]">
        <span className="flex items-center gap-2 text-ink-2">Gathering mastery <Stepper value={s.mastery} onChange={(v) => set({ mastery: v })} min={0} max={3000} step={50} width="w-20" /></span>
        <span className="flex items-center gap-2 text-ink-2" title="Item drop rate from buffs (Treant's Tear, Khan's Heart, Elixirs, pets…)">Extra drop rate % <Stepper value={s.dropBonus} onChange={(v) => set({ dropBonus: v })} min={0} max={500} step={5} width="w-16" /></span>
        <span className="flex items-center gap-2 text-ink-2">Minigame <PillGroup<Minigame> value={s.minigame} onChange={(v) => set({ minigame: v })} options={[{ id: "none", label: "Off" }, { id: "normal", label: "Normal" }, { id: "event", label: "Event" }]} /></span>
        <span className="flex items-center gap-2 text-ink-2">Hedgehog <Select className="w-24" value={String(s.hedgehog)} onChange={(v) => set({ hedgehog: Number(v) })} options={HEDGEHOG.map((h, i) => ({ id: String(i), label: h.label }))} /></span>
        <Toggle checked={s.agris} onChange={(v) => set({ agris: v })} label="Agris" />
        <Checkbox checked={s.afuaru} onChange={(v) => set({ afuaru: v })} label="Afuaru" />
        <Checkbox checked={s.chest} onChange={(v) => set({ chest: v })} label="Chests" />
        <Checkbox checked={s.chestX10} onChange={(v) => set({ chestX10: v })} label="x10 chests" />
        <Checkbox checked={s.fever} onChange={(v) => set({ fever: v })} label="Fever time" />
      </Card>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_440px] gap-4 max-[1400px]:grid-cols-[minmax(0,1fr)_400px]">
        <Card className="min-h-0" bodyClass="overflow-auto p-0">
          {!prices.pb || (prices.loading && !prices.pb.market.size) ? <Loading label="Pricing gathered items…" /> : !rows.length ? <Empty title="No rotation in this category" /> : (
            <table className="tbl text-[12.5px]">
              <thead className="sticky top-0 z-10 bg-panel"><tr>
                <SortTh id="name" text sort={sort} onSort={toggle}>Rotation</SortTh>
                <SortTh id="type" text sort={sort} onSort={toggle}>Type</SortTh>
                <SortTh id="gph" sort={sort} onSort={toggle} className="text-right">Gathers / h</SortTh>
                <SortTh id="sessions" sort={sort} onSort={toggle} className="text-right">Sessions</SortTh>
                <SortTh id="total" sort={sort} onSort={toggle} className="text-right">Silver / h</SortTh>
              </tr></thead>
              <tbody>
                {rows.map(({ res, total }) => {
                  const t = g.types.find((x) => x.id === res.rotation.type);
                  return (
                    <tr key={res.rotation.id} onClick={() => setSel(res.rotation.id)} className={cx("cursor-pointer", cur?.res.rotation.id === res.rotation.id && "bg-gold-tint")}>
                      <td className="font-medium">{res.rotation.name}</td>
                      <td className="text-ink-2">{t?.name ?? "–"}</td>
                      <td className="num text-right">{int(res.gph)}</td>
                      <td className="num text-right text-ink-3">{res.rotation.sessions} · {res.rotation.hours} h</td>
                      <td className="num text-right font-semibold text-gold-hi">{silver(total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
        <div className="min-h-0 overflow-auto pr-1">
          {cur && (
            <div className="space-y-3">
              <Card hero bodyClass="space-y-2">
                <div className="title-display text-[18px] font-semibold text-gold-hi">{cur.res.rotation.name}</div>
                <div className="num title-display text-[24px] font-semibold text-gold-hi">{silver(cur.total)}<span className="text-[13px] text-ink-2"> / hour</span></div>
                <div className="flex items-center gap-2 text-[12.5px] text-ink-2">
                  Gathers / hour <NumberField className="h-7 w-20" value={cur.res.gph} onChange={(v) => set({ customGph: { ...s.customGph, [cur.res.rotation.id]: Math.max(0, Math.round(v)) } })} />
                  {s.customGph[cur.res.rotation.id] > 0 && <button type="button" className="btn-ghost h-7 px-1.5 text-[11.5px]" onClick={() => { const c = { ...s.customGph }; delete c[cur.res.rotation.id]; set({ customGph: c }); }}>reset ({int(cur.res.rotation.gph)})</button>}
                  {cur.res.rotation.video && <button type="button" className="btn ml-auto h-7" onClick={() => openUrl(cur.res.rotation.video!)}><ExternalLink size={13} />Video</button>}
                </div>
              </Card>
              <Card title="Items per hour" bodyClass="overflow-x-auto p-0">
                <table className="tbl text-[12.5px]">
                  <thead><tr><th>Item</th><th className="text-right">/ h</th><th className="text-right">Silver / h</th></tr></thead>
                  <tbody>
                    {cur.items.map((i) => (
                      <tr key={i.item}><td className="max-w-[230px]"><ItemLine d={d} id={i.item} /></td><td className="num text-right">{i.perHour >= 10 ? int(i.perHour) : i.perHour.toFixed(2)}</td><td className="num text-right text-gold-hi">{silver(i.value)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          )}
        </div>
      </div>
      <div className="text-[11px] text-ink-3">Rotations, drop rates and Afuaru / chest / fever-time averages: BDO Workshop gathering calculator ({d.takenAt.slice(0, 10)}). Prices: Marketplace Tracker after tax.</div>
    </div>
  );
}