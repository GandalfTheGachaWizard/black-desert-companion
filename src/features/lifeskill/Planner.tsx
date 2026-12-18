import { useMemo, useState } from "react";
import { ChevronRight, Hammer, ShoppingCart } from "lucide-react";
import { Card, Empty, Loading, NumberField, PillGroup, SearchInput, Stat, cx } from "@/components/ui";
import { duration, int, silver } from "@/lib/format";
import { itemName, usePriceBook, useCalcSettings } from "./data";
import { craftRow, planSeconds, planTree, sellValue, shoppingList, yieldsPerCraft, type LifeData, type PlanNode, type PriceBook } from "./logic";
import { useLife } from "./store";
import { ItemLine, SKILL_LABEL } from "./widgets";

/** Ids a plan for `id` can touch (its recipe tree, 4 levels). */
function treeIds(d: LifeData, id: number, depth = 0, out = new Set<number>()): Set<number> {
  if (out.has(id) || depth > 4) return out;
  out.add(id);
  const r = d.recipes[id];
  if (!r) return out;
  for (const t of r.yl) for (const l of t.l) out.add(l[1]);
  for (const g of r.ing) for (const [a] of g.alt ?? [[g.id, g.q]]) treeIds(d, a, depth + 1, out);
  return out;
}

/** Plan a batch: what to buy, what to craft yourself, expected output and profit (BDO Workshop's Crafting Workshop, offline). */
export function Planner({ d }: { d: LifeData }) {
  const st = useLife();
  const settings = useCalcSettings();
  const [q, setQ] = useState("");
  const products = useMemo(() => Object.entries(d.recipes).map(([id, r]) => ({ id: Number(id), r, name: itemName(d, Number(id)) })).sort((a, b) => a.name.localeCompare(b.name)), [d]);
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t.length < 2 ? [] : products.filter((p) => p.name.toLowerCase().includes(t)).slice(0, 40);
  }, [q, products]);
  const id = st.product ?? null;
  const ids = useMemo(() => (id ? [...treeIds(d, id)] : []), [d, id]);
  const prices = usePriceBook(d, ids);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[320px_minmax(0,1fr)] gap-4 max-[1300px]:grid-cols-[270px_minmax(0,1fr)]">
      <Card className="min-h-0" bodyClass="flex min-h-0 flex-col gap-2 p-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search a product to craft…" autoFocus />
        <div className="min-h-0 flex-1 overflow-auto">
          {(matches.length ? matches : products.filter((p) => p.id === id)).map((p) => (
            <button key={p.id} type="button" onClick={() => st.set({ product: p.id, modes: {} })}
              className={cx("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-elevated", p.id === id && "bg-gold-tint")}>
              <ItemLine d={d} id={p.id} sub={`${SKILL_LABEL[p.r.s]}${p.r.d ? ` · ${p.r.d}` : ""}`} />
            </button>
          ))}
          {!matches.length && !id && <Empty title="Search a product">Type at least two letters, or use "Plan this craft" on the Best silver/h list.</Empty>}
        </div>
      </Card>
      <div className="min-h-0 overflow-auto pr-1">
        {!id ? <Card><Empty title="Pick a product to plan" icon={<Hammer size={26} />} /></Card>
          : !prices.pb || (prices.loading && !prices.pb.market.size) ? <Card><Loading label="Pricing the recipe tree…" /></Card>
          : <Plan d={d} id={id} pb={prices.pb} settings={settings} />}
      </div>
    </div>
  );
}

function Plan({ d, id, pb, settings }: { d: LifeData; id: number; pb: PriceBook; settings: ReturnType<typeof useCalcSettings> }) {
  const st = useLife();
  const r = d.recipes[id];
  const tree = useMemo(() => planTree(id, st.crafts, d, settings, pb, st.modes), [id, st.crafts, d, settings, pb, st.modes]);
  const shop = useMemo(() => shoppingList(tree), [tree]);
  const row = useMemo(() => craftRow(id, d, { ...settings, craftSubs: false }, pb), [id, d, settings, pb]);
  const y = yieldsPerCraft(id, r, settings.levels[r.s] ?? null, settings.mastery[r.s] ?? 0, d.mastery);
  const cost = shop.reduce((a, s) => a + (s.unit ?? 0) * s.qty, 0);
  const missing = shop.filter((s) => s.unit === null);
  const income = row ? (row.income * st.crafts) : 0;
  const secs = planSeconds(tree, settings, d);
  const profit = income - cost;
  const weight = shop.reduce((a, s) => a + (d.weights[s.id] ?? 0) * s.qty, 0);
  return (
    <div className="space-y-4">
      <Card hero bodyClass="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <ItemLine d={d} id={id} px={32} className="text-[17px] font-semibold" sub={`${SKILL_LABEL[r.s]}${r.d ? ` · ${r.d}` : ""}`} />
          <div className="ml-auto flex items-center gap-2 text-[12.5px] text-ink-2">
            Crafts <NumberField className="h-8 w-24" value={st.crafts} onChange={(v) => st.set({ crafts: Math.max(1, Math.round(v)) })} />
            <PillGroup value={String(st.crafts)} onChange={(v) => st.set({ crafts: Number(v) })} options={["100", "1000", "5000", "10000"].map((n) => ({ id: n, label: int(Number(n)) }))} />
          </div>
        </div>
        <div className="grid grid-cols-5 gap-3 max-[1300px]:grid-cols-3">
          <Stat label="You buy for" value={silver(cost)} sub={missing.length ? `${missing.length} item(s) without a price` : `${shop.length} items · ${int(weight)} LT`} />
          <Stat label="Expected income" value={silver(income)} sub={`${silver(y.product * st.crafts)} × ${itemName(d, y.productId)}`} tone="gold" />
          <Stat label="Profit" value={silver(profit)} tone={profit >= 0 ? "good" : "bad"} sub={`${silver(st.crafts ? profit / st.crafts : 0)} per craft`} />
          <Stat label="Crafting time" value={duration(secs * 1000, false)} sub={`${(secs / Math.max(1, st.crafts)).toFixed(2)} s per craft incl. sub-crafts`} />
          <Stat label="Silver / hour" value={silver(secs > 0 ? (profit / secs) * 3600 : 0)} tone="gold" sub="for the whole plan" />
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-4 max-[1400px]:grid-cols-1">
        <Card title="Recipe tree" actions={<span className="text-[11px] text-ink-3">switch an ingredient to Craft to make it yourself</span>} bodyClass="p-2">
          <Tree d={d} n={tree} pb={pb} depth={0} />
        </Card>
        <div className="space-y-4">
          <Card title={<span className="flex items-center gap-1.5"><ShoppingCart size={14} />Shopping list</span>} bodyClass="overflow-x-auto p-0">
            <table className="tbl text-[12.5px]">
              <thead><tr><th>Item</th><th className="text-right">Qty</th><th className="text-right">Each</th><th className="text-right">Total</th><th className="text-right">Stock</th></tr></thead>
              <tbody>
                {shop.map((s) => {
                  const m = pb.market.get(s.id);
                  return (
                    <tr key={s.id}>
                      <td><ItemLine d={d} id={s.id} sub={s.source === "vendor" ? "NPC vendor" : s.source === "none" ? "not on market: gather or craft it" : undefined} /></td>
                      <td className="num text-right">{int(s.qty)}</td>
                      <td className="num text-right text-ink-2">{s.unit === null ? "–" : silver(s.unit)}</td>
                      <td className="num text-right">{s.unit === null ? "–" : silver(s.unit * s.qty)}</td>
                      <td className={cx("num text-right", m && s.source === "market" && m.stock < s.qty ? "text-warn" : "text-ink-3")}>{m ? silver(m.stock) : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <Card title="Expected output" bodyClass="p-0">
            <table className="tbl text-[12.5px]">
              <tbody>
                <tr><td><ItemLine d={d} id={y.productId} /></td><td className="num text-right">{silver(y.product * st.crafts)}</td><td className="num text-right text-gold-hi">{silver(y.product * st.crafts * sellValue(y.productId, pb))}</td></tr>
                {y.rareId && <tr><td><ItemLine d={d} id={y.rareId} sub={`rare ${(y.rareChance * 100).toFixed(0)}% per craft`} /></td><td className="num text-right">{silver(y.rare * st.crafts)}</td><td className="num text-right text-gold-hi">{silver(y.rare * st.crafts * sellValue(y.rareId, pb))}</td></tr>}
                {Object.entries(y.sides).map(([sid, n]) => <tr key={sid}><td><ItemLine d={d} id={Number(sid)} sub="side proc" /></td><td className="num text-right">{(n * st.crafts).toFixed(1)}</td><td className="num text-right text-ink-2">{silver(n * st.crafts * sellValue(Number(sid), pb))}</td></tr>)}
              </tbody>
            </table>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Tree({ d, n, pb, depth }: { d: LifeData; n: PlanNode; pb: PriceBook; depth: number }) {
  const st = useLife();
  return (
    <div className={cx(depth > 0 && "ml-4 border-l border-line pl-2")}>
      {n.children.map((c, i) => (
        <div key={`${c.id}-${i}`}>
          <div className="flex items-center gap-2 py-1 text-[12.5px]">
            {c.mode === "craft" ? <ChevronRight size={13} className="rotate-90 text-gold" /> : <span className="w-[13px]" />}
            <ItemLine d={d} id={c.id} className="min-w-0 flex-1" sub={c.mode === "craft" ? `${int(c.crafts)} crafts` : c.unit === null ? "no price" : `${silver(c.unit)} each`} />
            <span className="num w-20 text-right">{int(c.need)}</span>
            {c.recipe ? (
              <PillGroup value={c.mode} onChange={(v) => st.set({ modes: { ...st.modes, [c.id]: v } })} options={[{ id: "buy", label: "Buy" }, { id: "craft", label: "Craft" }]} />
            ) : <span className="w-[104px] text-right text-[11px] text-ink-3">{c.source === "vendor" ? "vendor" : c.source === "market" ? "market" : "gather"}</span>}
          </div>
          {c.mode === "craft" && c.children.length > 0 && <Tree d={d} n={c} pb={pb} depth={depth + 1} />}
        </div>
      ))}
    </div>
  );
}