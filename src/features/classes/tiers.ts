import { create } from "zustand";
import { SITE, trpc } from "@/services/garmoth/core";

/** Garmoth's featured class tier lists + grind popularity (shared by Class Guides and the dashboard). */
export interface TierItem { paId: number; spec: string; note: string }
export interface TierRow { name: string; color: string; items: TierItem[] }
export interface TierList { slug: string; title: string; author: string; updated: string; rows: TierRow[]; url: string }
export interface PopRow { classId: number; spec: number; minutes: number; rank: number; deltaPct: number | null }
export interface Placement { list: TierList; tier: string; color: string; index: number; of: number; spec: string; note: string }

interface TierState { lists: TierList[]; pop: PopRow[]; loading: boolean; error: string | null; loaded: boolean }
export const useTiers = create<TierState>()(() => ({ lists: [], pop: [], loading: false, error: null, loaded: false }));

export async function loadTiers(force = false) {
  const s = useTiers.getState();
  if (s.loading || (s.loaded && !force)) return;
  useTiers.setState({ loading: true, error: null });
  try {
    const featured = await trpc<{ slug: string }[]>("tierList.featured", undefined, { force });
    const lists: TierList[] = [];
    for (const f of featured) {
      try {
        const tl = await trpc<any>("tierList.bySlug", { slug: f.slug }, { force });
        if (tl?.type !== "class-tier-list") continue;
        lists.push({
          slug: tl.slug, title: tl.title ?? "", author: tl.user_nickname ?? "", updated: tl.updated_at ?? "", url: `${SITE}/tier-list/${tl.slug}`,
          rows: (tl.rows ?? []).map((r: any) => ({
            name: r.name ?? "", color: r.color ?? "",
            items: (r.items ?? []).flatMap((it: any): TierItem[] => {
              const m = String(it?.id ?? "").match(/^(\d+)_([a-z]+)/);
              return m ? [{ paId: Number(m[1]), spec: m[2], note: String(it.note ?? "") }] : [];
            }),
          })),
        });
      } catch { /* skip a list that fails */ }
    }
    let pop: PopRow[] = [];
    try {
      const p = await trpc<any>("grindTracker.getClassPopularityGlobal", { window: "mom" }, { force });
      pop = (p?.rows ?? []).map((r: any) => ({ classId: Number(r.classId), spec: Number(r.spec), minutes: Number(r.minutes ?? 0), rank: Number(r.rank ?? 0), deltaPct: r.deltaPct ?? null }));
    } catch { /* optional */ }
    useTiers.setState({ lists, pop, loading: false, loaded: true });
  } catch (e) {
    useTiers.setState({ loading: false, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Where a class (PA id) / spec ("awak" | "succ" | "" = any) sits in each featured tier list. */
export function placements(lists: TierList[], paId: number, spec: string): Placement[] {
  const out: Placement[] = [];
  for (const list of lists) {
    list.rows.forEach((row, i) => {
      for (const it of row.items) {
        if (it.paId === paId && (!spec || it.spec === spec)) out.push({ list, tier: row.name || `Tier ${i + 1}`, color: row.color, index: i, of: list.rows.length, spec: it.spec, note: it.note });
      }
    });
  }
  return out;
}

export const SPEC_LABEL: Record<string, string> = { awak: "Awakening", succ: "Succession", asc: "Ascension" };
const POP_SPEC: Record<string, number> = { awak: 0, succ: 1, asc: 2 };
/** Grind popularity rows of a class (Garmoth class id) / spec. */
export function popularity(pop: PopRow[], gid: number, spec: string) {
  const total = pop.reduce((a, r) => a + r.minutes, 0) || 1;
  return pop.filter((r) => r.classId === gid && (!spec || r.spec === POP_SPEC[spec])).map((r) => ({
    ...r, share: r.minutes / total, of: pop.length, specName: ["Awakening", "Succession", "Ascension"][r.spec] ?? String(r.spec),
  }));
}
