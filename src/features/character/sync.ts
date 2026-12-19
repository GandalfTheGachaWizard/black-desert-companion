import { currentUser, garmothApi } from "@/services/garmoth/account";
import { useCharacter } from "./store";
import { buffBody, crystalBody, presetsFromGarmoth, type BuffPreset, type CrystalBuild } from "./logic";

/**
 * Saving crystal and consumable presets to the user's Garmoth account, through the routes garmoth.com's own editors use:
 *   GET  /<kind>/builds/<user>   { own: [...], other: [...] }
 *   POST /<kind>/builds/create   { name, <kind> }        → { own }
 *   POST /<kind>/builds/save     { edit: <full build> }  → { own }
 *   POST /<kind>/builds/delete   { id }                  → { own }
 * where <kind> is "crystals" (crystals: slot → id) or "consumables" (consumables: id[]).
 */
export type Kind = "crystals" | "consumables";
export type Api = (method: "GET" | "POST", path: string, body?: unknown) => Promise<any>;
type Preset = CrystalBuild | BuffPreset;

const contents = (kind: Kind, b: Preset) => (kind === "crystals" ? (b as CrystalBuild).crystals : (b as BuffPreset).consumables);
const synced = (kind: Kind, me: string, resp: unknown, garmothId: number) => {
  const p = presetsFromGarmoth(me, kind === "crystals" ? resp : null, kind === "consumables" ? resp : null);
  const found = (kind === "crystals" ? p.crystals : p.consumables).find((x) => x.garmothId === garmothId);
  if (!found) throw new Error("Garmoth didn't keep the preset; nothing was changed in the app.");
  return found.synced;
};
function assertMine(b: Preset, me: string) {
  if (b.readOnly || (b.owner && b.owner !== me)) throw new Error("This preset belongs to another Garmoth account. Copy it to make your own.");
}

/** Create or update the preset on Garmoth; returns what to store locally (its Garmoth id and the synced copy). */
export async function pushPreset(kind: Kind, b: Preset, api: Api, me: string): Promise<{ garmothId: number; owner: string; synced: string | null }> {
  assertMine(b, me);
  const list = await api("GET", `/${kind}/builds/${me}`);
  const own: any[] = Array.isArray(list?.own) ? list.own : [];
  const server = b.garmothId ? own.find((x) => Number(x?.id) === b.garmothId) : undefined;
  if (server) {
    const resp = await api("POST", `/${kind}/builds/save`, { edit: { ...server, name: b.name, [kind]: contents(kind, b) } });
    return { garmothId: b.garmothId!, owner: me, synced: synced(kind, me, resp, b.garmothId!) };
  }
  const before = new Set(own.map((x) => Number(x?.id)));
  const resp = await api("POST", `/${kind}/builds/create`, { name: b.name, [kind]: contents(kind, b) });
  const created = (Array.isArray(resp?.own) ? resp.own : []).find((x: any) => !before.has(Number(x?.id)));
  if (!created) throw new Error("Garmoth didn't create the preset (its preset limit may be reached).");
  const garmothId = Number(created.id);
  // Garmoth's own editor saves right after creating; do the same so the contents are stored even if create ignored them
  const check = synced(kind, me, resp, garmothId) === (kind === "crystals" ? crystalBody(b as CrystalBuild) : buffBody(b as BuffPreset));
  const final = check ? resp : await api("POST", `/${kind}/builds/save`, { edit: { ...created, name: b.name, [kind]: contents(kind, b) } });
  return { garmothId, owner: me, synced: synced(kind, me, final, garmothId) };
}

/** pushPreset, but a second call for the same preset while one runs gets the same result (no duplicate on Garmoth). */
const inflight = new Map<string, ReturnType<typeof pushPreset>>();
export function pushPresetOnce(kind: Kind, b: Preset, api: Api, me: string): ReturnType<typeof pushPreset> {
  const k = `${kind}:${b.id}`;
  let p = inflight.get(k);
  if (!p) { p = pushPreset(kind, b, api, me).finally(() => inflight.delete(k)); inflight.set(k, p); }
  return p;
}

export async function deletePreset(kind: Kind, b: Preset, api: Api, me: string): Promise<void> {
  assertMine(b, me);
  if (b.garmothId) await api("POST", `/${kind}/builds/delete`, { id: b.garmothId });
}

// ------------------------------------------------------------------ app wiring (signed-in user, store updates)
async function me(): Promise<string> {
  const u = await currentUser();
  if (!u) throw new Error("Connect your Garmoth account in Settings → Garmoth account to save presets there.");
  return u.url;
}
export async function saveCrystalPreset(id: string) {
  const st = useCharacter.getState();
  const b = st.crystalBuilds.find((x) => x.id === id);
  if (!b) return;
  st.updateCrystalBuild(id, await pushPresetOnce("crystals", b, garmothApi, await me()));
}
export async function saveBuffPreset(id: string) {
  const st = useCharacter.getState();
  const b = st.buffPresets.find((x) => x.id === id);
  if (!b) return;
  st.updateBuffPreset(id, await pushPresetOnce("consumables", b, garmothApi, await me()));
}
/** Delete in the app, and on Garmoth too when `onGarmoth` (and it is the user's). */
export async function removeCrystalPreset(id: string, onGarmoth: boolean) {
  const b = useCharacter.getState().crystalBuilds.find((x) => x.id === id);
  if (b && onGarmoth && b.garmothId) await deletePreset("crystals", b, garmothApi, await me());
  useCharacter.getState().removeCrystalBuild(id);
}
export async function removeBuffPreset(id: string, onGarmoth: boolean) {
  const b = useCharacter.getState().buffPresets.find((x) => x.id === id);
  if (b && onGarmoth && b.garmothId) await deletePreset("consumables", b, garmothApi, await me());
  useCharacter.getState().removeBuffPreset(id);
}
