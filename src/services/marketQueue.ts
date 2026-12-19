import { getText, throttle } from "./http";
import { arshaRegion } from "./marketService";
import type { Region } from "@/store/settings";

/**
 * Central Market registration queue ("waiting list"): expensive items (big gear, accessories, costumes…) are not
 * listed straight away; they wait a few minutes in a public queue before they can be bought, and in-game you can
 * see them under "Waiting for registration". arsha.io mirrors that list: GET /v2/{region}/GetWorldMarketWaitList.
 * Each entry: item id, enhancement level (sid), listed price and the epoch-seconds time it goes live.
 */
export interface QueuedItem { id: number; sid: number; name: string; price: number; liveAt: number /* epoch ms */ }

const ARSHA = "https://api.arsha.io";
const QUEUE_TTL = 60; // seconds: the queue turns over every few minutes

/** arsha answers a list, a single object when only one item is queued, or an empty object/array when nothing is. */
export function parseQueue(raw: unknown, now = Date.now()): QueuedItem[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && "id" in raw ? [raw] : [];
  return list
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && Number.isFinite(Number((x as { id?: unknown }).id)))
    .map((x) => ({ id: Number(x.id), sid: Number(x.sid ?? 0), name: String(x.name ?? `Item ${x.id}`), price: Number(x.price ?? 0), liveAt: Number(x.liveAt ?? 0) * 1000 }))
    .filter((x) => x.liveAt > now - 60_000) // drop entries already live (cache can lag a minute)
    .sort((a, b) => a.liveAt - b.liveAt);
}

export async function getQueue(region: Region, force = false): Promise<{ items: QueuedItem[]; fetchedAt: number; stale: boolean }> {
  await throttle("arsha", 4);
  const res = await getText(`${ARSHA}/v2/${arshaRegion(region)}/GetWorldMarketWaitList?lang=en`, { ttl: QUEUE_TTL, force });
  let raw: unknown = [];
  try { raw = JSON.parse(res.body); } catch { /* arsha sometimes answers an HTML error page */ }
  return { items: parseQueue(raw), fetchedAt: res.fetchedAt * 1000, stale: res.stale };
}

/** "4:05" until it goes live, or "live" once the time has passed. */
export function countdown(liveAt: number, now = Date.now()): string {
  const s = Math.round((liveAt - now) / 1000);
  if (s <= 0) return "live";
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}:${String(s % 60).padStart(2, "0")}`;
}
