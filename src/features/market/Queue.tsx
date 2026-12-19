import { useEffect, useState } from "react";
import { Bell, BellOff, Hourglass, RefreshCw, Star } from "lucide-react";
import { countdown, type QueuedItem } from "@/services/marketQueue";
import { Empty, ErrorBox, Loading, cx } from "@/components/ui";
import { ago, int, silver } from "@/lib/format";
import { useMarket } from "./store";
import { loadQueue, refreshQuotes, useMarketData } from "./data";
import { enhLabel } from "./logic";
import { ItemIcon } from "./Inspector";

/** Re-render every `ms` (countdowns). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), ms); return () => window.clearInterval(t); }, [ms]);
  return now;
}

/** Keep the registration queue fresh while a market view is open (arsha's copy is cached 60 s). */
export function useQueue(): void {
  useEffect(() => {
    void loadQueue(false);
    const t = window.setInterval(() => void loadQueue(false), 60_000);
    return () => window.clearInterval(t);
  }, []);
}

/** Queue entries carry the market sub-id; accessories and other 0–5 items use PRI…PEN, gear uses +1…+15 / PRI…PEN. */
export const queueLevel = (q: Pick<QueuedItem, "sid">) => enhLabel(q.sid, q.sid > 5 ? 20 : 5);
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/**
 * The Central Market's "waiting for registration" list: expensive items wait in a public queue (about 15 minutes)
 * before anyone can buy them. Shows what's coming, its price and a live countdown.
 */
export function QueueTable({ selected, onSelect, game }: { selected?: string | null; onSelect: (id: number, sid: number) => void; game?: boolean }) {
  const m = useMarket();
  const { queue, queueAt, queueLoading, queueError, grades } = useMarketData();
  const now = useNow();
  const watched = new Set(m.watch.map((w) => w.id));
  const th = game ? "bdo-th" : "";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cx("flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 text-[12px]", game ? "border-b border-[#3a3326] text-[#a9a294]" : "border-b border-line/70 text-ink-2")}>
        <Hourglass size={14} className={game ? "text-[#d9b45f]" : "text-gold"} />
        <span>
          <b className={game ? "text-[#e9d9b0]" : "text-ink"}>{queue.length}</b> {queue.length === 1 ? "item" : "items"} waiting for registration
          {queueAt && <span className="opacity-70"> · checked {ago(queueAt)}</span>}
        </span>
        <button type="button" className={cx("ml-auto inline-flex h-7 items-center gap-1.5 px-2", game ? "bdo-btn" : "btn")}
          title={m.queueAlerts ? "Notifications on: you get one when an item on your watchlist is queued" : "Notifications off"}
          onClick={() => m.set({ queueAlerts: !m.queueAlerts })}>
          {m.queueAlerts ? <Bell size={13} /> : <BellOff size={13} />}{m.queueAlerts ? "Notify: watchlist" : "Notify: off"}
        </button>
        <button type="button" className={cx("inline-flex h-7 items-center px-2", game ? "bdo-btn" : "btn")} title="Check now" onClick={() => void loadQueue(true)}>
          <RefreshCw size={13} className={cx(queueLoading && "animate-spin")} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {queueError && !queue.length ? <div className="p-3"><ErrorBox error={queueError} onRetry={() => void loadQueue(true)} /></div>
          : queueLoading && !queueAt ? <Loading label="Checking the registration queue…" />
          : !queue.length ? (
            <Empty title="Nothing waiting right now">
              Expensive items (boss gear, accessories, costumes…) wait about 15 minutes in a public queue before they go on sale. They show up here with a countdown.
            </Empty>
          ) : (
            <table className={cx("w-full", game ? "text-[13px]" : "tbl")}>
              <thead className={cx(game && "sticky top-0 z-10")}><tr>
                <th className={cx(th, "w-full text-left")}>Item</th>
                <th className={cx(th, "whitespace-nowrap text-right")}>Price</th>
                <th className={cx(th, "whitespace-nowrap text-right")}>Goes live</th>
                <th className={cx(th, "w-8")} />
              </tr></thead>
              <tbody>
                {queue.map((q) => {
                  const key = `${q.id}:${q.sid}`;
                  const left = q.liveAt - now;
                  const lvl = queueLevel(q);
                  const w = watched.has(q.id);
                  return (
                    <tr key={`${key}:${q.liveAt}:${q.price}`} className={cx("cursor-pointer", game ? cx("bdo-row", selected === key && "bdo-row-on") : selected === key && "sel")} onClick={() => onSelect(q.id, q.sid)}>
                      <td className={cx(game ? "py-1 pl-2" : "max-w-0")}>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ItemIcon id={q.id} grade={grades[q.id]} size={game ? 34 : 28} />
                          {lvl && <span className={cx("shrink-0 rounded border px-1 text-[10px] font-semibold", game ? "border-[#8a7440] text-[#f2d48a]" : "border-gold/50 text-gold-hi")}>{lvl}</span>}
                          <span className={cx("truncate font-medium", game && `bdo-grade-${grades[q.id] ?? 0}`)}>{q.name}</span>
                        </div>
                      </td>
                      <td className={cx("num whitespace-nowrap pr-3 text-right font-medium", game ? "text-[#f2d48a]" : "text-gold-hi")} title={`${int(q.price)} silver`}>{silver(q.price)}</td>
                      <td className="num whitespace-nowrap pr-3 text-right">
                        <span className={cx("font-semibold", left <= 0 ? "text-good" : left < 120_000 ? "text-warn" : game ? "text-[#e9d9b0]" : "text-ink")}>{countdown(q.liveAt, now)}</span>
                        <div className={cx("text-[10.5px]", game ? "text-[#8c8577]" : "text-ink-3")}>at {clock(q.liveAt)}</div>
                      </td>
                      <td className="pr-2 text-center">
                        <button type="button" className={cx("p-1", w ? (game ? "text-[#f2d48a]" : "text-gold-hi") : game ? "text-[#5c574d] hover:text-[#d9b45f]" : "text-ink-3 hover:text-gold-hi")}
                          title={w ? "On your watchlist" : "Add to watchlist (and get notified next time it's queued)"}
                          onClick={(e) => { e.stopPropagation(); if (!w) { m.add(q.id, m.addTo, q.sid); void refreshQuotes(false); } }}>
                          <Star size={14} fill={w ? "currentColor" : "none"} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
      </div>
    </div>
  );
}

/** Inspector banner: this item has listings waiting in the registration queue. */
export function QueueBanner({ id }: { id: number }) {
  const queue = useMarketData((s) => s.queue);
  const now = useNow();
  const mine = queue.filter((q) => q.id === id && q.liveAt > now - 60_000);
  if (!mine.length) return null;
  return (
    <div className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-[12px]">
      <div className="mb-1 flex items-center gap-1.5 font-semibold text-warn"><Hourglass size={13} />Waiting for registration</div>
      {mine.map((q) => (
        <div key={`${q.sid}:${q.liveAt}:${q.price}`} className="num flex items-center gap-2 text-ink-2">
          {queueLevel(q) && <span className="rounded border border-gold/50 px-1 text-[10px] font-semibold text-gold-hi">{queueLevel(q)}</span>}
          <span className="font-medium text-gold-hi">{silver(q.price)}</span>
          <span className="ml-auto">{q.liveAt > now ? <>live in <b className="text-ink">{countdown(q.liveAt, now)}</b> ({clock(q.liveAt)})</> : <b className="text-good">live now</b>}</span>
        </div>
      ))}
    </div>
  );
}
