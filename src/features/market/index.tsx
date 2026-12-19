import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Bell, Flame, Hourglass, MoreHorizontal, RefreshCw, Star } from "lucide-react";
import { lastDays, maxEnhance, quoteFor, searchItems, type ItemInfo } from "@/services/marketService";
import { Card, Empty, ErrorBox, Loading, PageHeader, Pill, PillGroup, SearchInput, Select, SourceNote, Toggle, cx } from "@/components/ui";
import { REGIONS, useSettings, type Region } from "@/store/settings";
import { setParams, useRoute } from "@/app/router";
import { ago, int, pct, silver } from "@/lib/format";
import { useAsync, useDebounced } from "@/lib/hooks";
import { useMarket } from "./store";
import { ensureQuotes, histKey, loadHot, loadQueue, refreshQuotes, useMarketData } from "./data";
import { useRows } from "./rows";
import { CATEGORIES, enhLabel, filterRows, sortRows, type CategoryFilter, type Row, type SortKey, type WatchCategory } from "./logic";
import { Inspector, ItemIcon } from "./Inspector";
import { MarketGame } from "./MarketGame";
import { QueueTable, useQueue } from "./Queue";
import { Sparkline } from "./Sparkline";

export default function MarketPage() {
  const m = useMarket();
  const region = useSettings((s) => s.region);
  const setSettings = useSettings((s) => s.set);
  const refreshMin = useSettings((s) => s.marketRefreshMin);
  const data = useMarketData();
  const { watchRows, hotRows } = useRows();
  const queueCount = useMarketData((s) => s.queue.length);
  const route = useRoute();
  useQueue();

  useEffect(() => ensureQuotes(), [region]);
  useEffect(() => { if (m.cat === "Hot") void loadHot(false); }, [m.cat, region]);

  // #/market?item=721003 (or 721003:5) selects that row
  useEffect(() => {
    const p = route.params.item;
    if (!p) return;
    const [id, enh] = p.split(":").map(Number);
    const key = `${id}:${enh || 0}`;
    if (m.watch.some((w) => `${w.id}:${w.enh}` === key)) m.set({ selected: key });
    else if (Number.isFinite(id)) m.set({ selected: `hot:${id}:${enh || 0}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params.item]);

  const select = (key: string | null) => {
    m.set({ selected: key });
    setParams({ item: key ? key.replace(/^hot:/, "") : undefined });
  };

  const rows = useMemo(() => {
    const base = m.cat === "Hot" ? hotRows : filterRows(watchRows, m.cat, m.favOnly);
    return m.cat === "Hot" ? (m.favOnly ? base.filter((r) => r.fav) : base) : sortRows(base, m.sort);
  }, [m.cat, m.favOnly, m.sort, watchRows, hotRows]);

  const sel = m.selected;
  const selected = useMemo(() => {
    if (!sel) return null;
    if (sel.startsWith("hot:")) {
      const [, id, enh] = sel.split(":").map(Number);
      return { id, enh, watched: null as string | null };
    }
    const w = m.watch.find((x) => `${x.id}:${x.enh}` === sel);
    return w ? { id: w.id, enh: w.enh, watched: sel } : null;
  }, [sel, m.watch]);

  // keep something selected so the inspector is never blank
  useEffect(() => {
    const cur = useMarket.getState().selected;
    const valid = !!cur && (cur.startsWith("hot:") || useMarket.getState().watch.some((w) => `${w.id}:${w.enh}` === cur));
    if (!valid && rows.length) m.set({ selected: rows[0].key });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, rows.length]);

  // entering the waiting list selects its first item (the inspector shows the queue banner and the order book)
  const queue = useMarketData((s) => s.queue);
  useEffect(() => {
    if (m.cat !== "Queue" || !queue.length) return;
    const cur = useMarket.getState().selected?.replace(/^hot:/, "");
    if (!queue.some((q) => `${q.id}:${q.sid}` === cur)) select(`hot:${queue[0].id}:${queue[0].sid}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.cat, queue]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: watchRows.length };
    for (const r of watchRows) if (r.cat) c[r.cat] = (c[r.cat] ?? 0) + 1;
    return c;
  }, [watchRows]);

  const refresh = () => {
    void refreshQuotes(true);
    if (m.cat === "Hot") void loadHot(true);
    if (m.cat === "Queue") void loadQueue(true);
  };

  return (
    <div className="flex h-full min-h-[640px] flex-col">
      <PageHeader title="Marketplace Tracker"
        subtitle={<>Live Central Market prices via arsha.io · {data.fetchedAt ? `updated ${ago(data.fetchedAt)}` : "loading"} · auto-refresh every {refreshMin} min</>}>
        <PillGroup<"classic" | "game"> value={m.layout ?? "classic"} onChange={(v) => m.set({ layout: v })}
          options={[{ id: "classic", label: "Tracker" }, { id: "game", label: "In-game market" }]} />
      </PageHeader>
      {m.layout === "game" ? <MarketGame /> : <>

      {/* top strip */}
      <Card className="mb-4" bodyClass="p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <ItemSearch />
          <Select<Region> className="w-32" value={region} onChange={(v) => setSettings({ region: v })} options={REGIONS} />
          <Toggle checked={m.favOnly} onChange={(v) => m.set({ favOnly: v })} label="Favorites only" />
          <button type="button" className="btn ml-auto" onClick={refresh} disabled={data.loading}>
            <RefreshCw size={14} className={cx(data.loading && "animate-spin")} />Refresh
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {(["All", ...CATEGORIES] as CategoryFilter[]).map((c) => (
            <Pill key={c} on={m.cat === c} onClick={() => m.set({ cat: c })}>
              {c}<span className="num text-[11px] text-ink-3">{counts[c] ?? 0}</span>
            </Pill>
          ))}
          <Pill on={m.cat === "Hot"} onClick={() => m.set({ cat: "Hot" })} title="Items whose price moved most recently (Central Market hot list)">
            <Flame size={12} className="text-warn" />Hot right now
          </Pill>
          <Pill on={m.cat === "Queue"} onClick={() => m.set({ cat: "Queue" })} title="Expensive items waiting ~15 min in the registration queue before they go on sale">
            <Hourglass size={12} className="text-gold" />Waiting list<span className={cx("num text-[11px]", queueCount ? "text-gold-hi" : "text-ink-3")}>{queueCount}</span>
          </Pill>
        </div>
      </Card>

      {/* split */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,68fr)_minmax(320px,32fr)] gap-4">
        <Card className="min-h-0" bodyClass="flex min-h-0 flex-col p-0">
          {data.error && <div className="p-3"><ErrorBox error={data.error} onRetry={refresh} /></div>}
          {m.cat === "Queue" ? <QueueTable selected={sel?.replace(/^hot:/, "") ?? null} onSelect={(id, sid) => select(`hot:${id}:${sid}`)} /> :
          <div className="min-h-0 flex-1 overflow-auto">
            {m.cat === "Hot" && data.hotLoading && !hotRows.length ? <Loading label="Loading hot list…" />
              : !rows.length ? (
                data.loading ? <Loading label="Loading prices…" /> : (
                  <Empty title={m.favOnly ? "No favourites here" : m.cat === "Hot" ? "Hot list unavailable" : `Nothing in ${m.cat}`}>
                    {m.favOnly ? "Star rows to mark them as favourites, or turn off Favorites only." : "Search the item database above and add items to your watchlist."}
                  </Empty>
                )
              ) : <Table rows={rows} selected={sel} onSelect={select} />}
          </div>}
          <div className="border-t border-line/70 px-3 py-1.5">
            <SourceNote stale={data.stale}>
              {m.cat === "Queue" ? "Registration queue, refreshed every minute" : m.cat === "Hot" ? `${hotRows.length} hot items` : `${rows.length} of ${watchRows.length} watched items`} · Source: Pearl Abyss Central Market ({REGIONS.find((r) => r.id === region)?.label}) via arsha.io
              {data.fromSeed > 0 && ` · ${data.fromSeed} prices from the bundled snapshot`}
            </SourceNote>
          </div>
        </Card>
        <div className="min-h-0">
          {selected ? <Inspector key={`${selected.id}:${selected.enh}`} id={selected.id} enh={selected.enh} watched={selected.watched} />
            : <Card className="h-full"><Empty title="Select an item">Click a row to see depth, history, alerts and the tax calculator.</Empty></Card>}
        </div>
      </div>
      </>}
    </div>
  );
}

// ------------------------------------------------------------------ table
const COLS: { key: SortKey | null; label: string; cls?: string; hot?: false }[] = [
  { key: null, label: "" }, { key: "name", label: "Item" }, { key: "price", label: "Base price", cls: "text-right" },
  { key: "change24h", label: "24h", cls: "text-right" }, { key: "change7d", label: "7d", cls: "text-right", hot: false },
  { key: "stock", label: "Stock", cls: "text-right" }, { key: "trades", label: "Trades", cls: "text-right max-[1400px]:hidden", hot: false },
  { key: null, label: "7-day", hot: false }, { key: null, label: "" },
];

function Table({ rows, selected, onSelect }: { rows: Row[]; selected: string | null; onSelect: (k: string) => void }) {
  const m = useMarket();
  const region = useSettings((s) => s.region);
  const { quotes, histories, grades } = useMarketData();
  const [menu, setMenu] = useState<{ row: Row; x: number; y: number } | null>(null);
  const isHot = m.cat === "Hot";

  const head = (c: (typeof COLS)[number], i: number) => {
    const w = c.key === "name" ? "w-full" : undefined;
    if (!c.key || isHot) return <th key={i} className={cx(c.cls, w)}>{isHot && c.key === "change24h" ? "Move" : c.label}</th>;
    const on = m.sort.key === c.key;
    return (
      <th key={i} className={cx(c.cls, w, "cursor-pointer select-none hover:text-ink", on && "text-gold-hi")}
        onClick={() => m.set({ sort: { key: c.key!, desc: on ? !m.sort.desc : c.key !== "name" } })}>
        {c.label}{on && (m.sort.desc ? " ▾" : " ▴")}
      </th>
    );
  };

  return (
    <>
      <table className="tbl">
        <thead><tr>{COLS.filter((c) => !isHot || c.hot !== false).map(head)}</tr></thead>
        <tbody>
          {rows.map((r) => {
            const bands = quotes[r.id];
            const q = quoteFor(bands, r.enh);
            const spark = q ? lastDays(histories[histKey(region, r.id, q.sid)] ?? [], 7) : [];
            const label = enhLabel(r.enh, maxEnhance(bands) || r.enh);
            return (
              <tr key={r.key} className={cx("cursor-pointer", selected === r.key && "sel")} onClick={() => onSelect(r.key)}
                onContextMenu={(e) => { if (!r.cat) return; e.preventDefault(); setMenu({ row: r, x: e.clientX, y: e.clientY }); }}>
                <td className="w-8 pr-0">
                  <button type="button" className={cx("text-ink-3 hover:text-gold-hi", r.fav && "text-gold-hi")}
                    title={r.cat ? (r.fav ? "Unfavourite" : "Favourite") : r.fav ? "On your watchlist" : "Add to watchlist"}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (r.cat) m.update(r.key, { fav: !r.fav });
                      else if (!r.fav) { m.add(r.id, m.addTo, r.enh); void refreshQuotes(false); }
                    }}>
                    <Star size={14} fill={r.fav ? "currentColor" : "none"} />
                  </button>
                </td>
                <td className="max-w-0">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ItemIcon id={r.id} grade={grades[r.id]} size={28} />
                    <span className="truncate font-medium">{r.name}</span>
                    {label && <span className="shrink-0 rounded border border-gold/50 px-1 text-[10px] font-semibold text-gold-hi">{label}</span>}
                    {r.hasAlert && <Bell size={11} className="shrink-0 text-info" />}
                  </div>
                </td>
                <td className="num text-right font-medium text-gold-hi" title={int(r.price)}>{silver(r.price)}</td>
                <td className="num text-right"><Delta v={r.change24h} /></td>
                {!isHot && <td className="num text-right"><Delta v={r.change7d} /></td>}
                <td className={cx("num text-right", r.stock === 0 && "text-bad")}>{int(r.stock)}</td>
                {!isHot && (
                  <td className="num text-right text-ink-2 max-[1400px]:hidden" title={r.lastSold ? `Last sale ${ago(r.lastSold)}` : undefined}>
                    {r.trades === null ? "–" : silver(r.trades)}
                    {r.lastSold && <div className="text-[10.5px] text-ink-3">{ago(r.lastSold)}</div>}
                  </td>
                )}
                {!isHot && <td className="w-20 py-0.5"><Sparkline points={spark} width={76} /></td>}
                <td className="w-8 pl-0">
                  {r.cat && (
                    <button type="button" className="btn-ghost h-6 px-1" aria-label="Row menu"
                      onClick={(e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); setMenu({ row: r, x: b.left - 170, y: b.bottom }); }}>
                      <MoreHorizontal size={14} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {menu && <RowMenu {...menu} onClose={() => setMenu(null)} />}
    </>
  );
}

function Delta({ v }: { v: number | null }) {
  if (v === null) return <span className="text-ink-3">–</span>;
  const up = v >= 0;
  return (
    <span className={cx("inline-flex items-center gap-0.5", Math.abs(v) < 0.05 ? "text-ink-2" : up ? "text-good" : "text-bad")}>
      {Math.abs(v) >= 0.05 && (up ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}{pct(Math.abs(v), 1, false)}
    </span>
  );
}

function RowMenu({ row, x, y, onClose }: { row: Row; x: number; y: number; onClose: () => void }) {
  const m = useMarket();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", esc); };
  }, [onClose]);
  const item = "flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[12.5px] hover:bg-gold-tint hover:text-gold-hi";
  return (
    <div ref={ref} className="card-hero fixed z-50 w-48 p-1 shadow-xl" style={{ left: Math.max(8, Math.min(x, window.innerWidth - 200)), top: Math.min(y, window.innerHeight - 300) }}>
      <div className="px-2.5 pb-1 pt-1.5 text-[11px] uppercase tracking-wider text-ink-3">Move to</div>
      {CATEGORIES.map((c) => (
        <button key={c} type="button" className={cx(item, row.cat === c && "text-gold-hi")} onClick={() => { m.update(row.key, { cat: c as WatchCategory }); onClose(); }}>
          {c}{row.cat === c && " ✓"}
        </button>
      ))}
      <div className="my-1 border-t border-line" />
      <button type="button" className={item} onClick={() => { m.update(row.key, { fav: !row.fav }); onClose(); }}>{row.fav ? "Unfavourite" : "Favourite"}</button>
      <button type="button" className={cx(item, "hover:text-bad")} onClick={() => { m.remove(row.key); onClose(); }}>Remove from watchlist</button>
    </div>
  );
}

// ------------------------------------------------------------------ search
function ItemSearch() {
  const m = useMarket();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const q = useDebounced(text, 200);
  const res = useAsync<ItemInfo[]>(() => searchItems(q, 14), [q]);
  const grades = useMarketData((s) => s.grades);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);
  const add = (it: ItemInfo) => {
    m.add(it.id, m.addTo);
    if (m.cat !== "All" && m.cat !== m.addTo) m.set({ cat: m.addTo });
    void refreshQuotes(false);
    setText("");
    setOpen(false);
  };
  return (
    <div ref={ref} className="relative w-[340px] max-w-full">
      <SearchInput value={text} onChange={(v) => { setText(v); setOpen(true); }} placeholder="Search any item to watch (e.g. Caphras, Kharazad)…" />
      {open && q.trim().length >= 2 && (
        <div className="card-hero absolute left-0 right-0 top-9 z-40 max-h-96 overflow-auto p-1 shadow-xl">
          <div className="flex items-center gap-2 px-2 py-1.5 text-[11.5px] text-ink-2">
            Add to
            <Select<WatchCategory> className="h-7 flex-1" value={m.addTo} onChange={(v) => m.set({ addTo: v })} options={CATEGORIES.map((c) => ({ id: c, label: c }))} />
          </div>
          {res.loading ? <Loading label="Searching…" /> : !res.data?.length ? <div className="px-2 py-3 text-[12.5px] text-ink-3">No item named “{q}”.</div> : res.data.map((it) => {
            const on = m.watch.some((w) => w.id === it.id);
            return (
              <button key={it.id} type="button" className="flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left hover:bg-gold-tint" onClick={() => add(it)}>
                <ItemIcon id={it.id} grade={grades[it.id] ?? it.grade} size={26} />
                <span className="min-w-0 flex-1 truncate">{it.name}</span>
                <span className="num text-[11px] text-ink-3">{on ? "watching" : `#${it.id}`}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
