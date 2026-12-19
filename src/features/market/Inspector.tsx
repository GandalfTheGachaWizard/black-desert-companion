import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Bell, Star, Trash2, Calculator, Layers } from "lucide-react";
import {
  change, getOrders, itemIcon, itemIconFallback, maxEnhance, quoteFor, GRADE_COLORS,
} from "@/services/marketService";
import { Card, Chip, Empty, ErrorBox, Loading, NumberField, RemoteImg, Select, Stepper, Toggle, cx } from "@/components/ui";
import { useSettings } from "@/store/settings";
import { ago, int, pct, silver } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { useMarket } from "./store";
import { MarketHistory } from "./History";
import { QueueBanner } from "./Queue";
import { checkAlerts, ensureItem, histKey, loadHistory, useMarketData } from "./data";
import { CATEGORIES, enhLabel, taxBreakdown, watchKey, type WatchCategory } from "./logic";

export function ItemIcon({ id, grade, size = 32 }: { id: number; grade?: number; size?: number }) {
  return (
    <div className="shrink-0 overflow-hidden rounded-md border bg-frame" style={{ width: size, height: size, borderColor: GRADE_COLORS[grade ?? 0] + "aa" }}>
      <RemoteImg src={itemIcon(id)} className="h-full w-full object-cover"
        fallback={<RemoteImg src={itemIconFallback(id)} className="h-full w-full object-cover" fallback={<div className="h-full w-full bg-elevated" />} />} />
    </div>
  );
}

const tone = (v: number | null) => (v === null ? undefined : v >= 0 ? "good" : "bad");

/** Right-hand drawer: price, depth, 30-day chart, stats, alerts and the tax/net payout calculator. */
export function Inspector({ id, enh, watched }: { id: number; enh: number; watched: string | null }) {
  const region = useSettings((s) => s.region);
  const settings = useSettings();
  const m = useMarket();
  const w = watched ? m.watch.find((x) => watchKey(x) === watched) : undefined;
  const bands = useMarketData((s) => s.quotes[id]);
  const grade = useMarketData((s) => s.grades[id]);
  const q = quoteFor(bands, enh);
  const sid = q?.sid ?? enh;
  const hist = useMarketData((s) => s.histories[histKey(region, id, sid)]);

  useEffect(() => void ensureItem(id), [id, region]);
  useEffect(() => void loadHistory(id, sid), [id, sid, region]);
  const traded = !!q && !!(q.basePrice || q.totalTrades);
  const orders = useAsync(() => (traded ? getOrders(id, sid, region) : Promise.resolve([])), [id, sid, region, traded]);

  const [calcPrice, setCalcPrice] = useState(0);
  useEffect(() => setCalcPrice(q?.basePrice ?? 0), [id, sid, q?.basePrice]);

  const price = q?.basePrice || null;
  const depth = useMemo(() => {
    const o = orders.data ?? [];
    return { sellers: o.reduce((a, b) => a + b.sellers, 0), buyers: o.reduce((a, b) => a + b.buyers, 0), levels: o.filter((x) => x.sellers || x.buyers).slice(0, 6) };
  }, [orders.data]);
  const tax = taxBreakdown(calcPrice, m.calcQty, settings);

  if (!bands && !q) return <Card className="h-full"><Loading label="Loading item…" /></Card>;
  if (!q || (!q.basePrice && !q.totalTrades)) return (
    <Card className="h-full">
      <Empty title="Not traded on the Central Market">
        {q?.name ?? "This item"} has no listing in this region (bound or craft-only items never appear on the market).
        {w && <button type="button" className="btn mx-auto mt-3" onClick={() => m.remove(watched!)}><Trash2 size={14} />Remove from watchlist</button>}
      </Empty>
    </Card>
  );
  const maxE = maxEnhance(bands);

  return (
    <Card className="h-full" bodyClass="overflow-auto space-y-4">
      {/* header */}
      <div className="flex items-start gap-3">
        <ItemIcon id={id} grade={grade} size={48} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold" style={{ color: GRADE_COLORS[grade ?? 0] }}>{q.name}</div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {q.minEnhance > 0 && <Chip tone="gold">{enhLabel(q.minEnhance, maxE)}</Chip>}
            {w ? <Chip>{w.cat}</Chip> : <Chip>Not on your watchlist</Chip>}
            {w && (w.below || w.above) && <Chip tone="info"><Bell size={10} className="mr-1" />Alert</Chip>}
          </div>
        </div>
        {w ? (
          <div className="flex gap-1">
            <button type="button" className={cx("btn-ghost", w.fav && "text-gold-hi")} title="Favourite" onClick={() => m.update(watched!, { fav: !w.fav })}>
              <Star size={16} fill={w.fav ? "currentColor" : "none"} />
            </button>
            <button type="button" className="btn-ghost hover:text-bad" title="Remove from watchlist" onClick={() => m.remove(watched!)}><Trash2 size={15} /></button>
          </div>
        ) : (
          <button type="button" className="btn-gold" onClick={() => m.add(id, m.addTo, q.minEnhance)}>+ Watch</button>
        )}
      </div>

      {/* price */}
      <div>
        <div className="title-display num text-[28px] font-semibold leading-none text-gold-hi">{silver(price)}</div>
        <div className="mt-1 text-[11.5px] text-ink-3">
          {int(price)} silver · last sold {silver(q.lastSoldPrice)} {q.lastSoldTime ? ago(q.lastSoldTime * 1000) : ""}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Chip tone={tone(change(hist ?? [], price, 1))}>24h {pct(change(hist ?? [], price, 1))}</Chip>
          <Chip tone={tone(change(hist ?? [], price, 7))}>7d {pct(change(hist ?? [], price, 7))}</Chip>
          <Chip tone={tone(change(hist ?? [], price, 30))}>30d {pct(change(hist ?? [], price, 30))}</Chip>
        </div>
      </div>

      <QueueBanner id={id} />

      {/* tracked enhancement level */}
      {w && q.bands.length > 1 && (
        <div className="flex items-center gap-2">
          <Layers size={14} className="text-gold" />
          <span className="text-[12.5px] text-ink-2">Track level</span>
          <Select className="ml-auto h-7 w-40" value={String(w.enh)}
            onChange={(v) => m.update(watched!, { enh: Number(v) })}
            options={q.bands.map((b) => ({ id: String(b.minEnhance), label: `${enhLabel(b.minEnhance, maxE) || "Base"} · ${silver(b.basePrice)}` }))} />
        </div>
      )}

      {/* depth */}
      <div>
        <div className="section-label mb-1.5">Market depth</div>
        {orders.error ? <ErrorBox error={orders.error} onRetry={() => orders.reload(true)} /> : orders.loading && !orders.data ? <Loading label="Loading orders…" /> : depth.sellers + depth.buyers === 0 ? (
          <div className="text-[12px] text-ink-3">
            The market does not publish order counts for this item right now{q.currentStock ? ` (${int(q.currentStock)} in stock)` : ""}.
          </div>
        ) : (
          <>
            <div className="flex h-3 overflow-hidden rounded-full bg-line">
              {depth.sellers + depth.buyers > 0 && <>
                <div className="bg-good/80" style={{ width: `${(depth.sellers / (depth.sellers + depth.buyers)) * 100}%` }} />
                <div className="bg-bad/80" style={{ width: `${(depth.buyers / (depth.sellers + depth.buyers)) * 100}%` }} />
              </>}
            </div>
            <div className="mt-1 flex justify-between text-[11.5px]">
              <span className="text-good">Listed (sell) {int(depth.sellers)}</span>
              <span className="text-bad">Pre-orders (buy) {int(depth.buyers)}</span>
            </div>
            {depth.levels.length > 0 && (() => {
              const top = Math.max(1, ...depth.levels.map((o) => Math.max(o.sellers, o.buyers)));
              return (
                <div className="mt-2 space-y-px text-[11.5px]">
                  <div className="grid grid-cols-[1fr_64px_1fr] px-1 pb-0.5 text-[10px] uppercase tracking-wider text-ink-3"><span>Listed</span><span className="text-center">Price</span><span className="text-right">Pre-orders</span></div>
                  {depth.levels.map((o) => (
                    <div key={o.price} className={cx("grid grid-cols-[1fr_64px_1fr] items-center rounded px-1 py-[2px]", o.price === price && "bg-gold-tint")}>
                      <div className="relative flex h-4 items-center justify-end">
                        {o.sellers > 0 && <div className="absolute inset-y-0 right-0 rounded-l bg-good/25" style={{ width: `${Math.max(4, (o.sellers / top) * 100)}%` }} />}
                        <span className="num relative pr-1.5 text-good">{o.sellers ? int(o.sellers) : ""}</span>
                      </div>
                      <span className={cx("num text-center", o.price === price ? "font-semibold text-gold-hi" : "text-ink-2")}>{silver(o.price)}</span>
                      <div className="relative flex h-4 items-center">
                        {o.buyers > 0 && <div className="absolute inset-y-0 left-0 rounded-r bg-bad/25" style={{ width: `${Math.max(4, (o.buyers / top) * 100)}%` }} />}
                        <span className="num relative pl-1.5 text-bad">{o.buyers ? int(o.buyers) : ""}</span>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </>
        )}
      </div>

      {/* history: price, stock, sold (24h / 7d / 30d / 3 months) */}
      <MarketHistory id={id} sid={sid} q={q} arshaHist={hist} />
      <div className="grid grid-cols-3 gap-x-3 gap-y-2 text-[11.5px]">
        <MiniStat label="In stock" value={int(q.currentStock)} />
        <MiniStat label="Total trades" value={silver(q.totalTrades)} />
        <MiniStat label="Price cap" value={`${silver(q.priceMin)}–${silver(q.priceMax)}`} />
      </div>

      {/* alerts */}
      {w && (
        <div>
          <div className="section-label mb-1.5 flex items-center gap-1.5"><Bell size={12} />Price alerts</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11.5px] text-ink-2">Notify at or below
              <NumberField silver className="mt-1 w-full" placeholder="e.g. 800m" value={w.below ?? 0} onChange={(v) => { m.update(watched!, { below: v || null }); checkAlerts(); }} />
            </label>
            <label className="text-[11.5px] text-ink-2">Notify at or above
              <NumberField silver className="mt-1 w-full" placeholder="e.g. 1.2b" value={w.above ?? 0} onChange={(v) => { m.update(watched!, { above: v || null }); checkAlerts(); }} />
            </label>
          </div>
          <div className="mt-1 text-[11px] text-ink-3">Checked on every refresh (every {settings.marketRefreshMin} min, on any page). Fires once per crossing.</div>
        </div>
      )}

      {/* tax */}
      <div className="rounded-md border border-line bg-frame/50 p-3">
        <div className="section-label mb-2 flex items-center gap-1.5"><Calculator size={12} />Tax & net payout</div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 text-[11.5px] text-ink-2">Sell price
            <NumberField silver className="mt-1 w-full" value={calcPrice} onChange={setCalcPrice} />
          </label>
          <label className="text-[11.5px] text-ink-2">Qty
            <div className="mt-1"><Stepper value={m.calcQty} onChange={(v) => m.set({ calcQty: v })} min={1} max={999999} /></div>
          </label>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Toggle checked={settings.valuePack} onChange={(v) => settings.set({ valuePack: v })} label="Value Pack" />
          <Toggle checked={settings.merchantRing} onChange={(v) => settings.set({ merchantRing: v })} label="Merchant's Ring" />
          <label className="flex items-center gap-1.5 text-[12.5px] text-ink-2">Family fame
            <NumberField className="h-7 w-20" value={settings.familyFame} onChange={(v) => settings.set({ familyFame: Math.max(0, Math.round(v)) })} />
          </label>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
          <MiniStat label="Gross" value={silver(tax.gross)} />
          <MiniStat label="Tax" value={<span className="text-bad">−{silver(tax.tax)}</span>} />
          <MiniStat label={`Net · ${tax.keptPct.toFixed(1)}%`} value={<span className="text-good">{silver(tax.net)}</span>} />
        </div>
      </div>

      {w && <MoveCategory value={w.cat} onChange={(cat) => m.update(watched!, { cat })} />}
    </Card>
  );
}

function MiniStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-ink-3">{label}</div>
      <div className="num truncate font-medium text-ink">{value}</div>
    </div>
  );
}

function MoveCategory({ value, onChange }: { value: WatchCategory; onChange: (c: WatchCategory) => void }) {
  return (
    <div className="flex items-center gap-2 text-[12.5px] text-ink-2">
      Category
      <Select className="ml-auto h-7 w-40" value={value} onChange={onChange} options={CATEGORIES.map((c) => ({ id: c, label: c }))} />
    </div>
  );
}
