import { create } from "zustand";
import snapshot from "@/data/bosses-schedule.json";
import { getJson, getText } from "@/services/http";
import { API, SITE, balanced, jsLiteral, trpc } from "@/services/garmoth/core";
import { scheduleFromBundle, type Schedule } from "./schedule";

/**
 * Schedule source: Garmoth's boss-timer entry bundle, refreshed at most daily (disk-cached by http.ts); the bundled
 * snapshot (scripts/extract-bosses.mjs) covers first run offline.
 */
interface BossData {
  schedule: Schedule;
  live: boolean; // schedule came from garmoth.com this session (or its cache)
  fetchedAt: number | null;
  stale: boolean;
  error: string | null;
  loading: boolean;
  load: (force?: boolean) => Promise<void>;
}

const SNAP = snapshot as unknown as Schedule;

export const useBossData = create<BossData>()((set, get) => ({
  schedule: SNAP,
  live: false,
  fetchedAt: null,
  stale: false,
  error: null,
  loading: false,
  load: async (force = false) => {
    if (get().loading) return;
    set({ loading: true });
    try {
      const page = await getText(`${SITE}/boss-timer`, { ttl: 24 * 3600, force });
      const src = page.body.match(/<script type="module" src="([^"]+)"/)?.[1];
      if (!src) throw new Error("Garmoth boss-timer entry script not found");
      const js = await getText(new URL(src, SITE).href, { ttl: 7 * 24 * 3600 });
      const s = scheduleFromBundle(js.body, jsLiteral, balanced);
      if (!s) throw new Error("boss schedule not found in Garmoth's bundle");
      set({ schedule: { ...s, source: `${SITE}/boss-timer` }, live: true, fetchedAt: page.fetchedAt ? page.fetchedAt * 1000 : Date.now(), stale: !!page.stale, error: null, loading: false });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), loading: false });
    }
  },
}));

let started = false;
export function ensureSchedule() {
  if (started) return;
  started = true;
  void useBossData.getState().load();
}

// ---------------------------------------------------------------- Garmoth community data

export interface GreaterRow { hour: string; boss_id: string; yes_votes: number; votes: number; created_at: string; is_boss_greater: boolean }
/** Last ~100 world-boss spawns with Garmoth's "greater boss" vote result. */
export async function getGreater(region: string, force = false): Promise<GreaterRow[]> {
  return (await getJson<GreaterRow[]>(`${API}/world-greater-boss?region=${region}`, { ttl: 1800, force })) as GreaterRow[];
}
/** Greater-spawn share per boss over that window. */
export function greaterRates(rows: GreaterRow[]): Record<string, { greater: number; total: number }> {
  const out: Record<string, { greater: number; total: number }> = {};
  for (const r of rows) {
    const o = (out[r.boss_id] ??= { greater: 0, total: 0 });
    o.total++;
    if (r.is_boss_greater) o.greater++;
  }
  return out;
}

export interface FieldCall { boss: string; channel: string; hp: number | null; at: number }
/** Live field-boss channel calls (Garmoth field boss tracker). Shape is read defensively: the feature is new upstream. */
export async function getFieldCalls(region: string, force = false): Promise<FieldCall[]> {
  const d = await trpc<{ calls?: Record<string, unknown>[] }>("fieldBosses.history", { region }, { ttl: 60, force });
  return (d?.calls ?? []).flatMap((c) => {
    const boss = String(c.boss_id ?? c.boss ?? c.name ?? "");
    const at = Date.parse(String(c.created_at ?? c.spawn_at ?? c.updated_at ?? ""));
    if (!boss || !Number.isFinite(at)) return [];
    return [{ boss, channel: String(c.channel ?? c.server ?? ""), hp: typeof c.hp === "number" ? c.hp : null, at }];
  });
}
