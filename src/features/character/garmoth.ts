import { getText } from "@/services/http";
import { ASSETS, SITE, nuxtState } from "@/services/garmoth/core";
import { checkAccount, garmothApi, useGarmothAccount } from "@/services/garmoth/account";
import type { Region } from "@/store/settings";
import { characterFromGarmoth, presetsFromGarmoth, type BuffDef, type Character, type Db, type GarmothBuilder, type GarmothPresets, type ItemDef, type SocketDef } from "./logic";

/**
 * Live Garmoth data for the Character Planner (disk-cached by the http layer, stale copy when offline):
 *   /api/equipment/items   per-enhancement stats, rarity and icon of every equipment item (≈5.5 MB, cached 24 h)
 *   /api/crystals          reforge stones + lightstones (socket items)
 *   /api/consumables       buff items (cron meals, draughts, villa, church, furniture…) with their stats
 *   /character/<slug>      public character page (SSR payload: GearBuilder.character + builds)
 */
const API = "https://api.garmoth.com/api";
const DAY = 24 * 3600;
// Stats/icons are identical in every region; the region only changes Garmoth's price table (used for gear worth).
const gRegion = (r: Region) => (r === "asia" ? "sea" : r);

export const garmothImg = (path: string | null | undefined) => (path ? `${ASSETS}/img/${path}` : null);
export const placeholderImg = (name: string) => `${ASSETS}/icons/placeholder/${name}.png`;

let dbPromise: Promise<Db & { fetchedAt: number; stale: boolean; region: string }> | null = null;
let dbRegion: Region | null = null;
export function loadDb(region: Region, force = false) {
  if (dbPromise && !force && dbRegion === region) return dbPromise;
  dbRegion = region;
  const reg = gRegion(region);
  dbPromise = (async () => {
    const [items, crystals] = await Promise.all([
      getText(`${API}/equipment/items?region=${reg}&lang=us`, { ttl: DAY, force }),
      getText(`${API}/crystals?region=${reg}&lang=us`, { ttl: DAY, force }),
    ]);
    const raw = JSON.parse(items.body).items as Record<string, any>;
    const itemMap = new Map<number, ItemDef>();
    for (const v of Object.values(raw)) {
      if (!v?.main_key) continue;
      itemMap.set(Number(v.main_key), {
        id: Number(v.main_key), name: v.name, rarity: Number(v.rarity) || 0, type: Number(v.type) || 0, img: v.img ?? null,
        enh: Array.isArray(v.enhancements) ? v.enhancements : [], sockets: Number(v.crystals) || 0, group: v.group ?? null,
        classes: Array.isArray(v.classes) ? v.classes.map(Number) : null,
        enhGroup: v.chance === null || v.chance === undefined ? null : Number(v.chance),
        cron: v.cron ? (Array.isArray(v.cron) ? Object.fromEntries(v.cron.map((c: number, i: number) => [i, c])) : v.cron) : null,
        sorting: Number(v.sorting) || 0,
        craft: Array.isArray(v.craft) ? v.craft : null,
        parentId: v.parent_id ? Number(v.parent_id) : null,
        transform: Array.isArray(v.transform) ? v.transform.map(Number) : null,
        caphrasCategory: v.caphras_category ?? null,
      });
    }
    const sockMap = new Map<number, SocketDef>();
    for (const v of Object.values(JSON.parse(crystals.body) as Record<string, any>)) {
      if (!v?.main_key) continue;
      sockMap.set(Number(v.main_key), {
        id: Number(v.main_key), name: v.lang ?? v.name, rarity: Number(v.rarity) || 0, type: Number(v.type) || 0, img: v.img ?? null,
        stats: Array.isArray(v.stats) ? {} : v.stats ?? {}, lightstone: !!Number(v.is_lightstone),
        group: v.group ?? null, price: v.price === null || v.price === undefined ? null : Number(v.price), hidden: !!Number(v.hidden), sorting: Number(v.sorting) || 0,
      });
    }
    const prices = (JSON.parse(items.body).prices ?? {}) as Record<string, number>;
    return { items: itemMap, sockets: sockMap, prices, region: reg, fetchedAt: Math.min(items.fetchedAt, crystals.fetchedAt) * 1000, stale: items.stale || crystals.stale };
  })();
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

let buffPromise: Promise<Map<number, BuffDef>> | null = null;
export function loadBuffs(region: Region, force = false) {
  if (buffPromise && !force) return buffPromise;
  buffPromise = (async () => {
    const r = await getText(`${API}/consumables?region=${gRegion(region)}&lang=us`, { ttl: DAY, force });
    const m = new Map<number, BuffDef>();
    for (const v of Object.values(JSON.parse(r.body) as Record<string, any>)) {
      if (!v?.main_key || !v.stats || Array.isArray(v.stats)) continue;
      m.set(Number(v.main_key), { id: Number(v.main_key), name: v.lang ?? v.name, type: v.type, img: v.img ?? null, stats: v.stats, rarity: Number(v.rarity) || 0 });
    }
    return m;
  })();
  buffPromise.catch(() => { buffPromise = null; });
  return buffPromise;
}

/**
 * Crystal and consumable presets of a Garmoth user. Signed in as that user: all of them (`complete`); otherwise the
 * public ones. A list that failed to load is null, so the caller leaves the app's copy alone.
 */
export async function fetchPresets(owner: string, force = true): Promise<{ owner: string; crystals: GarmothPresets["crystals"] | null; consumables: GarmothPresets["consumables"] | null; complete: boolean }> {
  const me = useGarmothAccount.getState().user ?? (useGarmothAccount.getState().hasToken ? await checkAccount() : null);
  const complete = me?.url === owner;
  const get = async (kind: "crystals" | "consumables") => {
    try {
      return complete ? await garmothApi("GET", `/${kind}/builds/${owner}`) : JSON.parse((await getText(`${API}/${kind}/builds/${owner}`, { ttl: 600, force })).body);
    } catch { return null; }
  };
  const [c, b] = await Promise.all([get("crystals"), get("consumables")]);
  const p = presetsFromGarmoth(owner, c, b);
  return { owner, crystals: c ? p.crystals : null, consumables: b ? p.consumables : null, complete };
}

/** Download a public Garmoth character (every filled build becomes a preset) with its owner's crystal & consumable presets. */
export async function fetchCharacter(slug: string, force = true): Promise<{ char: Character; presets: Awaited<ReturnType<typeof fetchPresets>> | null }> {
  const r = await getText(`${SITE}/character/${slug}`, { ttl: 600, force });
  const st = nuxtState(r.body);
  const gb = (st?.pinia?.GearBuilder ?? {}) as GarmothBuilder;
  if (!gb.character && st?.data?.character) gb.character = st.data.character;
  const ch = characterFromGarmoth(slug, gb);
  if (!ch.userUrl) return { char: ch, presets: null };
  const presets = await fetchPresets(ch.userUrl, force);
  // the crystals each build's score was taken with (its linked Garmoth crystal preset)
  for (const p of ch.presets) {
    const b = presets.crystals?.find((x) => x.garmothId === p.crystalBuildId);
    if (b) p.crystals = { ...b.crystals };
  }
  return { char: ch, presets };
}
