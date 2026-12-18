import { useMemo } from "react";
import { Card, Chip, Empty, Loading, Stepper, Toggle, cx } from "@/components/ui";
import { silver } from "@/lib/format";
import { usePriceBook } from "./data";
import { royalRows, type LifeData } from "./logic";
import { useLife } from "./store";
import { ItemLine } from "./widgets";

/** Royal Workshop (Land of the Morning Light): profit per workshop hour, materials bought on the market. */
export function Royal({ d }: { d: LifeData }) {
  const st = useLife();
  const ids = useMemo(() => [...new Set(d.royal.recipes.flatMap((r) => r.materials.map((m) => m.id)))], [d]);
  const prices = usePriceBook(d, ids);
  const rows = useMemo(() => (prices.pb ? royalRows(d, prices.pb, st.tradingLevel, st.bargain) : []), [d, prices.pb, st.tradingLevel, st.bargain]);
  const rooms = useMemo(() => new Map(d.royal.workshops.flatMap((w) => w.rooms.map((r) => [r.key, `${w.name} · ${r.name}`] as const))), [d]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Card bodyClass="flex flex-wrap items-center gap-5 p-3 text-[12.5px]">
        <span className="flex items-center gap-2 text-ink-2">Trading level <Stepper value={st.tradingLevel} onChange={(v) => st.set({ tradingLevel: v })} min={1} max={300} step={1} width="w-16" /></span>
        <Toggle checked={st.bargain} onChange={(v) => st.set({ bargain: v })} label="Bargain trade goods" />
        <span className="text-ink-3">Trade goods include the max distance bonus. Materials marked "yours" aren't on the market and count as free.</span>
      </Card>
      <Card className="min-h-0 flex-1" bodyClass="overflow-auto p-0">
        {!prices.pb || (prices.loading && !prices.pb.market.size) ? <Loading label="Pricing materials…" /> : !rows.length ? <Empty title="No recipes" /> : (
          <table className="tbl text-[12.5px]">
            <thead className="sticky top-0 z-10 bg-panel"><tr><th>Good</th><th>Materials</th><th className="text-right">Hours</th><th className="text-right">Sale</th><th className="text-right">Bought</th><th className="text-right">Profit / hour</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.recipe.id}>
                  <td><ItemLine d={d} id={r.recipe.product} sub={`${rooms.get(r.recipe.room) ?? ""} · ${r.recipe.sale.kind === "trade" ? "trade good" : "delivery"}`} /></td>
                  <td><div className="flex flex-wrap gap-x-3 gap-y-1">{r.recipe.materials.map((m) => (
                    <span key={m.id} className="flex items-center gap-1 whitespace-nowrap"><ItemLine d={d} id={m.id} className="max-w-[180px]" /><span className="num text-ink-2">×{m.qty}</span>{r.ownMaterials.includes(m.id) && <Chip tone="info">yours</Chip>}</span>
                  ))}</div></td>
                  <td className="num text-right">{r.recipe.hours}</td>
                  <td className="num text-right">{silver(r.sale)}</td>
                  <td className="num text-right text-ink-2">{silver(r.bought)}</td>
                  <td className={cx("num text-right font-semibold", r.perHour < 0 ? "text-bad" : "text-gold-hi")}>{silver(r.perHour)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <div className="text-[11px] text-ink-3">Recipes: BDO Workshop Royal Workshop ({d.takenAt.slice(0, 10)}). A craft takes its hours at 150 worker speed.</div>
    </div>
  );
}
