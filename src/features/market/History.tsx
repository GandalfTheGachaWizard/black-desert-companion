import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getGarmothUpdates, historyView, localSamples, mergeSamples, RANGES, rangeOf, sampleKey, type HistRange, type Sample } from "@/services/marketHistory";
import type { HistoryPoint, Quote } from "@/services/marketService";
import { Chip, Loading, PillGroup, cx } from "@/components/ui";
import { useSettings } from "@/store/settings";
import { useAsync } from "@/lib/hooks";
import { int, pct, silver } from "@/lib/format";
import { useMarket } from "./store";
import { useMarketData } from "./data";

/** Garmoth history request per range: one extra day gives the baseline sample before the range starts
 *  (30 stays 30: Garmoth switches from 8-hourly to daily samples above 30 days). */
const FETCH_DAYS: Record<HistRange, number> = { "24h": 2, "7d": 8, "30d": 30, "90d": 91 };
const GRID = "#2A2F3B", TICK = { fill: "#646C7B", fontSize: 10 };
const TIP = { contentStyle: { background: "#1D212B", border: "1px solid #2A2F3B", borderRadius: 6, fontSize: 12 }, labelStyle: { color: "#9AA2B1" } };

const tickFmt = (range: HistRange) => (t: number) => {
  const d = new Date(t);
  return range === "24h" ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
};
const labelFmt = (range: HistRange, bucket = false) => (t: unknown) => {
  const d = new Date(Number(t));
  if (bucket && range !== "24h") return d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
};

/**
 * Inspector history: price, stock and units sold over 24h / 7d / 30d / 3 months (Garmoth market tracker + our own
 * refresh samples + the live quote). Falls back to arsha's daily price history (price only) when Garmoth is unreachable.
 */
export function MarketHistory({ id, sid, q, arshaHist }: { id: number; sid: number; q: Quote; arshaHist: HistoryPoint[] | undefined }) {
  const region = useSettings((s) => s.region);
  const range = useMarket((s) => s.histRange) ?? "7d";
  const set = useMarket((s) => s.set);
  const fetchedAt = useMarketData((s) => s.fetchedAt);
  const g = useAsync((force) => getGarmothUpdates(id, sid, region, FETCH_DAYS[range], force), [id, sid, region, range]);

  const samples = useMemo<Sample[]>(() => {
    const live: Sample = { t: fetchedAt ?? Date.now(), price: q.basePrice, trades: q.totalTrades, stock: q.currentStock };
    const garmoth = g.data ?? [];
    // Garmoth down: arsha's daily prices still draw the price chart (no stock / trades)
    const fallback = !garmoth.length && g.error ? (arshaHist ?? []).map((h) => ({ t: h.t, price: h.price, trades: 0, stock: 0 })) : [];
    return mergeSamples(garmoth, fallback, localSamples(sampleKey(region, id, sid)), [live]);
  }, [g.data, g.error, arshaHist, region, id, sid, q.basePrice, q.totalTrades, q.currentStock, fetchedAt]);
  const now = useMemo(() => Date.now(), [samples, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = useMemo(() => historyView(samples, range, now), [samples, range, now]);
  const hasVolume = v.sold !== null;
  const { days, bucketMs } = rangeOf(range);
  const domain: [number, number] = [now - days * 86400_000, now];
  const xAxis = (bucket = false) => (
    <XAxis dataKey="t" type="number" scale="time" domain={bucket ? [domain[0] - bucketMs / 2, domain[1]] : domain} tickFormatter={tickFmt(range)} tick={TICK} stroke={GRID} minTickGap={28} />
  );
  const bucketWord = range === "24h" ? "hour" : "day";

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <div className="section-label">History</div>
        <div className="ml-auto"><PillGroup<HistRange> value={range} onChange={(r) => set({ histRange: r })} options={RANGES.map((r) => ({ id: r.id, label: r.label }))} /></div>
      </div>
      {g.loading && !g.data && v.points.length < 2 ? <Loading label="Loading history…" /> : v.points.length < 2 ? (
        <div className="text-[12px] text-ink-3">No trade history in this range{g.error ? " (Garmoth's market tracker is unreachable right now)" : ""}.</div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-x-3 gap-y-2 text-[11.5px]">
            <Mini label="Change" value={<span className={cx(v.change !== null && (v.change >= 0 ? "text-good" : "text-bad"))}>{pct(v.change)}</span>} />
            <Mini label="Low" value={silver(v.low)} />
            <Mini label="High" value={silver(v.high)} />
            <Mini label="Average" value={silver(v.avg)} />
            <Mini label={`Sold (${rangeOf(range).label})`} value={hasVolume ? int(v.sold) : "–"} />
            <Mini label="Sold / day" value={v.soldPerDay === null ? "–" : int(v.soldPerDay)} />
            <Mini label="Stock now" value={int(q.currentStock)} />
            <Mini label="Avg stock" value={hasVolume && v.stockAvg !== null ? int(v.stockAvg) : "–"} />
          </div>

          <Chart title="Price">
            <AreaChart data={v.points} syncId={`mh:${id}`} syncMethod="value" margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
              <defs><linearGradient id="mhPrice" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#C8A256" stopOpacity={0.35} /><stop offset="100%" stopColor="#C8A256" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
              {xAxis()}
              <YAxis tickFormatter={(x) => silver(x, 1)} tick={TICK} stroke={GRID} width={48} domain={["auto", "auto"]} />
              <Tooltip {...TIP} labelFormatter={labelFmt(range)} formatter={(x) => [int(Number(x)), "Price"]} />
              {v.avg && <ReferenceLine y={v.avg} stroke="#9AA2B1" strokeDasharray="4 4" />}
              <Area type="monotone" dataKey="price" stroke="#C8A256" strokeWidth={2} fill="url(#mhPrice)" dot={false} isAnimationActive={false} />
            </AreaChart>
          </Chart>

          {hasVolume ? (
            <>
              <Chart title="Stock (listed)">
                <AreaChart data={v.points.filter((p) => p.trades > 0)} syncId={`mh:${id}`} syncMethod="value" margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
                  <defs><linearGradient id="mhStock" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5AA6F0" stopOpacity={0.3} /><stop offset="100%" stopColor="#5AA6F0" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
                  {xAxis()}
                  <YAxis tickFormatter={(x) => silver(x, 1)} tick={TICK} stroke={GRID} width={48} domain={[0, "auto"]} />
                  <Tooltip {...TIP} labelFormatter={labelFmt(range)} formatter={(x) => [int(Number(x)), "In stock"]} />
                  <Area type="stepAfter" dataKey="stock" stroke="#5AA6F0" strokeWidth={1.5} fill="url(#mhStock)" dot={false} isAnimationActive={false} />
                </AreaChart>
              </Chart>
              <Chart title={`Sold per ${bucketWord}`}>
                <BarChart data={v.buckets} syncId={`mh:${id}`} syncMethod="value" margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
                  {xAxis(true)}
                  <YAxis tickFormatter={(x) => silver(x, 1)} tick={TICK} stroke={GRID} width={48} domain={[0, "auto"]} />
                  <Tooltip {...TIP} cursor={{ fill: "rgba(255,255,255,0.04)" }} labelFormatter={labelFmt(range, true)} formatter={(x) => [x === null || x === undefined ? "no data" : int(Number(x)), "Sold"]} />
                  <Bar dataKey="sold" fill="#6FBF73" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </Chart>
            </>
          ) : (
            <div className="text-[11.5px] text-ink-3">Stock and sales history need Garmoth's market tracker, which is unreachable right now; showing daily prices from arsha.io.</div>
          )}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-3">
            <span>Garmoth market tracker{g.data?.length ? "" : " (unavailable)"} + this app's own refreshes{range === "24h" ? " (finer detail for watched items)" : ""}</span>
            {range === "24h" && <Chip>Garmoth samples every 8 h</Chip>}
          </div>
        </div>
      )}
    </div>
  );
}

function Chart({ title, children }: { title: string; children: React.ReactElement }) {
  return (
    <div>
      <div className="mb-0.5 text-[11px] text-ink-3">{title}</div>
      <div className="h-32"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-ink-3">{label}</div>
      <div className="num truncate font-medium text-ink">{value}</div>
    </div>
  );
}
