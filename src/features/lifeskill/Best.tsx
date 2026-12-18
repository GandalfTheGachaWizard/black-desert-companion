import { useEffect, useMemo, useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import { Card, Chip, Empty, Loading, NumberField, Pill, SearchInput, cx } from "@/components/ui";
import { int, silver, ago } from "@/lib/format";
import { itemName, usePriceBook, useCalcSettings } from "./data";
import { priceIds, rankCrafts, SKILLS, type CraftRow, type LifeData } from "./logic";
import { useLife } from "./store";
import { ItemLine, SKILL_LABEL, SortTh, sortBy, useTableSort, type SortCol } from "./widgets";

const COLS: SortCol<CraftRow>[] = [
  { id: "perHour", get: (r) => r.perHour },
  { id: "profit", get: (r) => r.profit },
  { id: "craftsPerHour", get: (r) => r.craftsPerHour },
  { id: "salesPerDay", get: (r) => r.salesPerDay },
  { id: "skill", get: (r) => SKILL_LABEL[r.skill], text: true },
];

const per = (v: number) => (Math.abs(v) >= 100 ? int(v) : v >= 1 ? v.toFixed(1) : v.toFixed(2));

/** Every cooking / alchemy / processing craft ranked by silver per hour at your mastery and current market prices. */
export function BestSilver({ d }: { d: LifeData }) {
  const st = useLife();
  const settings = useCalcSettings();
  const ids = useMemo(() => priceIds(d), [d]);
  const prices = usePriceBook(d, ids);
  const [sel, setSel] = useState<number | null>(null);
  const { sort, toggle } = useTableSort("best", { key: "perHour", desc: true });
  const rows = useMemo(() => (prices.pb && prices.pb.market.size ? rankCrafts(d, settings, prices.pb, st.skills) : []), [d, settings, prices.pb, st.skills]);
  const list = useMemo(() => {
    const t = st.search.trim().toLowerCase();
    const out = rows.filter((r) => (!t || itemName(d, r.yields.productId).toLowerCase().includes(t) || r.detail.toLowerCase().includes(t)) && (!st.minSales || r.salesPerDay === null || r.salesPerDay >= st.minSales));
    const cols: SortCol<CraftRow>[] = [...COLS, { id: "name", get: (r) => itemName(d, r.yields.productId), text: true }];
    return sortBy(out, cols, sort);
  }, [rows, st.search, st.minSales, d, sort]);
  // remember the top crafts for the dashboard card
  useEffect(() => {
    if (prices.loading || !rows.length) return;
    const top = rows.filter((r) => (r.salesPerDay ?? 0) >= 1000).slice(0, 5).map((r) => ({ id: r.id, name: itemName(d, r.yields.productId), skill: r.skill, perHour: r.perHour, at: Date.now() }));
    st.set({ lastTop: top });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prices.loading, rows]);
  const cur = list.find((r) => r.id === sel) ?? list[0] ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput className="w-64" value={st.search} onChange={(v) => st.set({ search: v })} placeholder="Search product…" />
        {SKILLS.map((k) => (
          <Pill key={k} on={st.skills.includes(k)} onClick={() => st.set({ skills: st.skills.includes(k) ? (st.skills.length > 1 ? st.skills.filter((x) => x !== k) : st.skills) : [...st.skills, k] })}>{SKILL_LABEL[k]}</Pill>
        ))}
        <span className="ml-2 text-[12px] text-ink-2">Min sold / day</span>
        <NumberField className="h-8 w-24" value={st.minSales} onChange={(v) => st.set({ minSales: Math.max(0, Math.round(v)) })} placeholder="0" />
        <div className="ml-auto flex items-center gap-2 text-[12px] text-ink-3">
          {prices.loading ? <span className="text-gold">Loading market prices {prices.done}/{prices.total}…</span> : prices.fetchedAt ? <span>Market prices {ago(prices.fetchedAt)}{prices.stale ? " (offline copy)" : ""}</span> : null}
          <button type="button" className="btn h-8" onClick={prices.reload} disabled={prices.loading}><RefreshCw size={13} />Refresh</button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_400px] gap-4 max-[1400px]:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="min-h-0" bodyClass="overflow-auto p-0">
          {!rows.length ? (prices.loading || !prices.pb?.market.size ? <Loading label={`Pricing ${prices.total} items on the Marketplace Tracker…`} /> : <Empty title="No profitable craft found" />) : (
            <table className="tbl text-[12.5px]">
              <thead className="sticky top-0 z-10 bg-panel">
                <tr>
                  <th className="w-8">#</th>
                  <SortTh id="name" text sort={sort} onSort={toggle}>Product</SortTh>
                  <SortTh id="skill" text sort={sort} onSort={toggle}>Skill</SortTh>
                  <SortTh id="profit" sort={sort} onSort={toggle} className="text-right">Profit / craft</SortTh>
                  <SortTh id="craftsPerHour" sort={sort} onSort={toggle} className="text-right">Crafts / h</SortTh>
                  <SortTh id="perHour" sort={sort} onSort={toggle} className="text-right">Silver / h</SortTh>
                  <SortTh id="salesPerDay" sort={sort} onSort={toggle} className="text-right" title="Snapshot from BDO Workshop's market tracker">Sold / day</SortTh>
                </tr>
              </thead>
              <tbody>
                {list.slice(0, 400).map((r, i) => (
                  <tr key={r.id} onClick={() => setSel(r.id)} className={cx("cursor-pointer", cur?.id === r.id && "bg-gold-tint")}>
                    <td className="num text-ink-3">{i + 1}</td>
                    <td><ItemLine d={d} id={r.yields.productId} sub={r.detail || undefined} /></td>
                    <td className="text-ink-2">{SKILL_LABEL[r.skill]}</td>
                    <td className={cx("num text-right", r.profit < 0 && "text-bad")}>{silver(r.profit)}</td>
                    <td className="num text-right text-ink-2">{int(r.craftsPerHour)}</td>
                    <td className={cx("num text-right font-semibold", r.perHour < 0 ? "text-bad" : "text-gold-hi")}>{silver(r.perHour)}</td>
                    <td className={cx("num text-right", r.salesPerDay !== null && r.salesPerDay < 1000 ? "text-warn" : "text-ink-2")} title={r.stock === null ? undefined : `${int(r.stock)} listed now`}>{r.salesPerDay === null ? "–" : silver(r.salesPerDay)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <div className="min-h-0 overflow-auto pr-1">{cur ? <CraftDetail d={d} r={cur} /> : <Card><Empty title="Pick a craft" /></Card>}</div>
      </div>
      <div className="text-[11px] text-ink-3">
        {list.length} crafts · buy prices = cheaper of vendor and market; sale = market price after your tax · "Sold / day" is BDO Workshop's snapshot ({d.takenAt.slice(0, 10)}): a craft only earns this much per hour while the market absorbs it.
      </div>
    </div>
  );
}

function CraftDetail({ d, r }: { d: LifeData; r: CraftRow }) {
  const st = useLife();
  const y = r.yields;
  return (
    <div className="space-y-3">
      <Card hero bodyClass="space-y-2">
        <ItemLine d={d} id={y.productId} px={32} className="text-[16px] font-semibold" sub={`${SKILL_LABEL[r.skill]}${r.detail ? ` · ${r.detail}` : ""} · ${r.seconds.toFixed(2)} s per craft`} />
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div><div className="text-[11.5px] text-ink-2">Silver / hour</div><div className={cx("num title-display text-[22px] font-semibold", r.perHour < 0 ? "text-bad" : "text-gold-hi")}>{silver(r.perHour)}</div></div>
          <div><div className="text-[11.5px] text-ink-2">Profit / craft</div><div className="num title-display text-[22px] font-semibold">{silver(r.profit)}</div></div>
        </div>
        <button type="button" className="btn mt-1" onClick={() => st.set({ view: "planner", product: r.id, modes: {} })}>Plan this craft <ArrowRight size={14} /></button>
      </Card>
      <Card title="Per craft" bodyClass="p-0">
        <table className="tbl text-[12.5px]">
          <tbody>
            <tr><td><ItemLine d={d} id={y.productId} /></td><td className="num text-right">× {per(y.product)}</td><td className="num text-right text-gold-hi">{silver(r.productValue)}</td></tr>
            {y.rareId && <tr><td><ItemLine d={d} id={y.rareId} sub={`rare proc ${(y.rareChance * 100).toFixed(0)}%`} /></td><td className="num text-right">× {per(y.rare)}</td><td className="num text-right text-gold-hi">{st.sellRare ? silver(r.rareValue) : "kept"}</td></tr>}
            {Object.entries(y.sides).map(([id, n]) => <tr key={id}><td><ItemLine d={d} id={Number(id)} sub="side proc" /></td><td className="num text-right">× {per(n)}</td><td className="num text-right text-ink-2">{st.sellSides ? "incl." : "–"}</td></tr>)}
            {r.treasureValue > 0 && <tr><td className="text-ink-2">Crafting treasures (NPC value)</td><td /><td className="num text-right text-gold-hi">{silver(r.treasureValue)}</td></tr>}
            <tr className="font-semibold"><td>Income</td><td /><td className="num text-right text-gold-hi">{silver(r.income)}</td></tr>
          </tbody>
        </table>
      </Card>
      <Card title="Ingredients" bodyClass="p-0">
        <table className="tbl text-[12.5px]">
          <thead><tr><th>Item</th><th className="text-right">Qty</th><th className="text-right">Each</th><th className="text-right">Cost</th></tr></thead>
          <tbody>
            {r.ingredients.map((g, i) => (
              <tr key={i}>
                <td><ItemLine d={d} id={g.id} sub={[g.group, g.source === "vendor" ? "vendor" : g.source === "craft" ? "crafted" : g.source === "none" ? "no price" : null].filter(Boolean).join(" · ") || undefined} /></td>
                <td className="num text-right">{g.qty}</td>
                <td className="num text-right text-ink-2">{g.unit === null ? "–" : silver(g.unit)}</td>
                <td className="num text-right">{g.unit === null ? "–" : silver(g.unit * g.qty)}</td>
              </tr>
            ))}
            <tr className="font-semibold"><td>Cost</td><td /><td /><td className="num text-right">{silver(r.cost)}</td></tr>
          </tbody>
        </table>
      </Card>
      {r.salesPerDay !== null && r.salesPerDay < r.craftsPerHour * r.yields.product && (
        <Chip tone="warn" title="BDO Workshop snapshot">Market sells ~{silver(r.salesPerDay)}/day, you'd make {silver(r.craftsPerHour * r.yields.product)}/h</Chip>
      )}
    </div>
  );
}