import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Hourglass, RefreshCw, Star } from "lucide-react";
import { getCategoryList, getQuotes, itemDb, quoteFor, searchItems, type ListItem } from "@/services/marketService";
import { RemoteImg, cx } from "@/components/ui";
import { useSettings } from "@/store/settings";
import { useAsync, useDebounced } from "@/lib/hooks";
import { int, silver } from "@/lib/format";
import CATS from "@/data/market-categories.json";
import { useMarket, type MarketState } from "./store";
import { loadQueue, refreshQuotes, useMarketData } from "./data";
import { watchKey } from "./logic";
import { Inspector, ItemIcon } from "./Inspector";
import { QueueTable } from "./Queue";


/**
 * In-game style Central Market: the category tree on the left (every main / sub-category of the in-game market,
 * src/data/market-categories.json), the item list in the middle, the selected item on the right.
 * Same data as the classic tracker (arsha.io), same inspector, same watchlist.
 */
interface Cat { id: number; name: string; sub: { id: number; name: string }[] }
const CATEGORIES = (CATS as { categories: Cat[] }).categories;
const catIcon = (id: number) => `https://assets.garmoth.com/icons/market/${id}.png`;
type GameSort = NonNullable<MarketState["gameSort"]>;
interface GameRow { id: number; enh: number; name: string; price: number; stock: number; trades: number }

export function MarketGame() {
  const m = useMarket();
  const region = useSettings((s) => s.region);
  const quotes = useMarketData((s) => s.quotes);
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), 250);
  const [open, setOpen] = useState<number | null>(typeof m.gameMain === "number" ? m.gameMain : null);
  const [sel, setSel] = useState<{ id: number; enh: number } | null>(null);
  const [grades, setGrades] = useState<Map<number, number>>(new Map());
  useEffect(() => { void itemDb().then((db) => setGrades(new Map([...db.values()].map((i) => [i.id, i.grade])))); }, []);

  // category listing (a whole main category = all of its sub-categories)
  const list = useAsync(async (force) => {
    if (q.length >= 2 || typeof m.gameMain !== "number") return null;
    const cat = CATEGORIES.find((c) => c.id === m.gameMain);
    if (!cat) return null;
    const subs = m.gameSub === null ? cat.sub.map((s) => s.id) : [m.gameSub];
    const out: ListItem[] = [];
    for (const s of subs) out.push(...(await getCategoryList(cat.id, s, region, force)).items);
    return out;
  }, [m.gameMain, m.gameSub, region, q.length >= 2]);

  // market-wide search (like the in-game search box): names from the item database, prices for the hits
  const search = useAsync(async () => {
    if (q.length < 2) return null;
    const hits = await searchItems(q, 60);
    const res = await getQuotes(hits.map((h) => h.id), region);
    return hits.flatMap((h): GameRow[] => {
      const b = quoteFor(res.quotes.get(h.id), 0);
      return b && (b.basePrice || b.totalTrades) ? [{ id: h.id, enh: 0, name: h.name, price: b.basePrice, stock: b.currentStock, trades: b.totalTrades }] : [];
    });
  }, [q, region]);

  const rows = useMemo<GameRow[]>(() => {
    let r: GameRow[];
    if (q.length >= 2) r = search.data ?? [];
    else if (m.gameMain === "watch") {
      r = m.watch.flatMap((w) => {
        const b = quoteFor(quotes[w.id], w.enh);
        return b ? [{ id: w.id, enh: w.enh, name: b.name, price: b.basePrice, stock: b.currentStock, trades: b.totalTrades }] : [];
      });
    } else r = (list.data ?? []).map((i) => ({ id: i.id, enh: 0, name: i.name, price: i.basePrice, stock: i.currentStock, trades: i.totalTrades }));
    const s = m.gameSort;
    if (!s) return r;
    const v = (x: GameRow) => (s.key === "name" ? x.name : s.key === "price" ? x.price : s.key === "stock" ? x.stock : x.trades);
    return [...r].sort((a, b) => {
      const c = typeof v(a) === "string" ? String(v(a)).localeCompare(String(v(b))) : (v(a) as number) - (v(b) as number);
      return s.desc ? -c : c;
    });
  }, [q, search.data, m.gameMain, m.watch, m.gameSort, quotes, list.data]);

  useEffect(() => { if (!sel && rows.length) setSel({ id: rows[0].id, enh: rows[0].enh }); }, [rows, sel]);
  const loading = q.length >= 2 ? search.loading : m.gameMain === "watch" ? false : list.loading;
  const queueCount = useMarketData((s) => s.queue.length);
  const showQueue = m.gameMain === "queue" && q.length < 2;
  const queue = useMarketData((s) => s.queue);
  useEffect(() => { if (showQueue && queue.length && !queue.some((x) => x.id === sel?.id && x.sid === sel?.enh)) setSel({ id: queue[0].id, enh: queue[0].sid }); }, [showQueue, queue, sel]);
  const pick = (main: number | "watch" | "queue", sub: number | null) => { m.set({ gameMain: main, gameSub: sub }); setText(""); setSel(null); };
  const watched = sel ? m.watch.find((w) => w.id === sel.id && w.enh === sel.enh) : undefined;
  const title = q.length >= 2 ? `Search: ${q}` : m.gameMain === "watch" ? "My watchlist" : m.gameMain === "queue" ? "Waiting for registration"
    : (() => { const c = CATEGORIES.find((x) => x.id === m.gameMain); const s = c?.sub.find((x) => x.id === m.gameSub); return s ? `${c!.name} › ${s.name}` : c?.name ?? ""; })();

  const sortBy = (key: GameSort["key"]) => {
    const cur = m.gameSort;
    m.set({ gameSort: cur?.key === key ? (cur.desc === (key === "name") ? null : { key, desc: !cur.desc }) : { key, desc: key !== "name" } });
  };
  const head = (key: GameSort["key"], label: string, cls = "") => (
    <th className={cx("bdo-th cursor-pointer select-none", cls, m.gameSort?.key === key && "text-[#f2d48a]")} onClick={() => sortBy(key)}
      aria-sort={m.gameSort?.key === key ? (m.gameSort.desc ? "descending" : "ascending") : "none"}>
      {label}{m.gameSort?.key === key ? (m.gameSort.desc ? " ▾" : " ▴") : ""}
    </th>
  );

  return (
    <div className="bdo-market grid min-h-0 flex-1 grid-cols-[230px_minmax(0,1fr)_minmax(320px,30%)] gap-3 max-[1250px]:grid-cols-[200px_minmax(0,1fr)_300px]">
      {/* category tree */}
      <nav className="bdo-panel min-h-0 overflow-auto py-1" aria-label="Market categories">
        <button type="button" className={cx("bdo-cat", m.gameMain === "watch" && "bdo-cat-on")} onClick={() => pick("watch", null)}>
          <Star size={16} className="text-[#d9b45f]" /><span className="flex-1">My watchlist</span><span className="text-[11px] text-[#8c8577]">{m.watch.length}</span>
        </button>
        <button type="button" className={cx("bdo-cat", m.gameMain === "queue" && "bdo-cat-on")} onClick={() => pick("queue", null)} title="Expensive items waiting ~15 min before they go on sale">
          <Hourglass size={16} className="text-[#d9b45f]" /><span className="flex-1">Waiting list</span><span className={cx("text-[11px]", queueCount ? "text-[#f2d48a]" : "text-[#8c8577]")}>{queueCount}</span>
        </button>
        <div className="mx-3 my-1 border-t border-[#3a3326]" />
        {CATEGORIES.map((c) => {
          const isOpen = open === c.id;
          return (
            <div key={c.id}>
              <button type="button" className={cx("bdo-cat", m.gameMain === c.id && m.gameSub === null && "bdo-cat-on")} aria-expanded={isOpen}
                onClick={() => { setOpen(isOpen && m.gameMain === c.id ? null : c.id); pick(c.id, null); }}>
                <RemoteImg src={catIcon(c.id)} className="size-[22px] shrink-0 object-contain opacity-90" />
                <span className="flex-1 truncate">{c.name}</span>
                {isOpen ? <ChevronDown size={13} className="text-[#8c8577]" /> : <ChevronRight size={13} className="text-[#8c8577]" />}
              </button>
              {isOpen && c.sub.map((s) => (
                <button key={s.id} type="button" className={cx("bdo-sub", m.gameMain === c.id && m.gameSub === s.id && "bdo-cat-on")} onClick={() => pick(c.id, s.id)}>{s.name}</button>
              ))}
            </div>
          );
        })}
      </nav>

      {/* item list */}
      <section className="bdo-panel flex min-h-0 flex-col">
        <div className="flex items-center gap-2 border-b border-[#3a3326] p-2">
          <input className="bdo-input h-8 flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search the Central Market…" aria-label="Search the Central Market" />
          <button type="button" className="bdo-btn h-8" title="Refresh prices" onClick={() => (q.length >= 2 ? search.reload(true) : m.gameMain === "queue" ? void loadQueue(true) : m.gameMain === "watch" ? void refreshQuotes(true) : list.reload(true))}>
            <RefreshCw size={14} className={cx(loading && "animate-spin")} />
          </button>
        </div>
        <div className="bdo-title px-3 py-1.5">{title}{!showQueue && <span className="ml-2 text-[11px] font-normal text-[#8c8577]">{loading ? "loading…" : `${rows.length} items`}</span>}</div>
        {showQueue ? <QueueTable game selected={sel ? `${sel.id}:${sel.enh}` : null} onSelect={(id, sid) => setSel({ id, enh: sid })} /> :
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-10"><tr>{head("name", "Item", "text-left")}{head("price", "Base price", "text-right")}{head("stock", "In stock", "text-right")}{head("trades", "Total trades", "text-right")}<th className="bdo-th w-8" /></tr></thead>
            <tbody>
              {rows.map((r) => {
                const on = sel?.id === r.id && sel.enh === r.enh;
                const w = m.watch.find((x) => x.id === r.id && x.enh === r.enh);
                const g = grades.get(r.id) ?? 0;
                return (
                  <tr key={`${r.id}:${r.enh}`} className={cx("bdo-row cursor-pointer", on && "bdo-row-on")} onClick={() => setSel({ id: r.id, enh: r.enh })}>
                    <td className="py-1 pl-2"><span className="flex min-w-0 items-center gap-2.5"><ItemIcon id={r.id} grade={g} size={34} /><span className={cx("truncate", `bdo-grade-${g}`)}>{r.name}</span></span></td>
                    <td className="num pr-3 text-right text-[#f2d48a]">{int(r.price)}</td>
                    <td className={cx("num pr-3 text-right", r.stock ? "text-[#d8d2c4]" : "text-[#c46a5a]")}>{r.stock ? int(r.stock) : "Out of stock"}</td>
                    <td className="num pr-3 text-right text-[#8c8577]">{silver(r.trades)}</td>
                    <td className="pr-2 text-center">
                      <button type="button" className={cx("p-1", w ? "text-[#f2d48a]" : "text-[#5c574d] hover:text-[#d9b45f]")} title={w ? "Remove from watchlist" : "Add to watchlist"}
                        onClick={(e) => { e.stopPropagation(); if (w) m.remove(watchKey(w)); else { m.add(r.id, m.addTo, r.enh); void refreshQuotes(false); } }}>
                        <Star size={14} fill={w ? "currentColor" : "none"} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!loading && !rows.length && (
            <div className="p-6 text-center text-[13px] text-[#8c8577]">
              {q.length >= 2 ? `No listed item named “${q}”.` : m.gameMain === "watch" ? "Your watchlist is empty: star items to add them." : list.error ? `Couldn't load this category (${list.error}).` : "No items listed in this category right now."}
            </div>
          )}
        </div>}
      </section>

      {/* selected item */}
      <div className="min-h-0">
        {sel ? <Inspector key={`${sel.id}:${sel.enh}`} id={sel.id} enh={sel.enh} watched={watched ? watchKey(watched) : null} />
          : <div className="bdo-panel flex h-full items-center justify-center text-[13px] text-[#8c8577]">Select an item</div>}
      </div>
    </div>
  );
}
