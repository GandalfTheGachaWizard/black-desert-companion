import { create } from "zustand";
import { persisted } from "@/store/persist";
import { getJson } from "@/services/http";
import { SITE, trpc } from "@/services/garmoth/core";
import bundled from "@/data/guide-briefs.json";
import { BRIEF_VERSION, guideKind, guideText, heuristicBrief, type Brief, type GuideKind, type GuideMeta } from "./condense";
import { foundryUrl, garmothUrl, type Site, type SourceRef } from "./topics";

const WP = "https://www.blackdesertfoundry.com/wp-json/wp/v2";

/** One guide document from one site. */
export interface FullGuide { site: Site; slug: string; title: string; author: string; html: string; modified: string; desc: string; url: string; category: string }

// ------------------------------------------------------------------ bundled topics (scripts/precondense-guides.mjs)
/** A cheat sheet shipped with the app; several guides about the same content (Garmoth + BD Foundry) are merged into one. */
export interface Topic { id: string; title: string; kind: GuideKind; model: string; at: string; sources: SourceRef[]; brief: Brief }
type BundleV1 = { briefs?: Record<string, { title: string; modified: string; kind: GuideKind; category?: string; model: string; at: string; brief: Brief }> };
type IndexItem = { id: string; title: string; kind: GuideKind; sources: SourceRef[] };
type BundleV2 = { version: 2; topics: Record<string, Omit<Topic, "id">>; index?: IndexItem[]; model: string; takenAt: string };
const B = bundled as unknown as Partial<BundleV2> & BundleV1;
export const TOPICS: Topic[] = B.version === 2 && B.topics
  ? Object.entries(B.topics).map(([id, t]) => ({ id, ...t }))
  : Object.entries(B.briefs ?? {}).map(([slug, b]) => ({
    id: `garmoth:${slug}`, title: b.title, kind: b.kind, model: b.model, at: b.at, brief: b.brief,
    sources: [{ site: "garmoth" as const, slug, title: b.title, url: garmothUrl(slug), modified: b.modified, category: b.category ?? "" }],
  }));
export const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));
/** Every known topic (condensed or not yet), with its sources: Garmoth + BD Foundry guides. */
export const INDEX: IndexItem[] = B.index?.length ? B.index : TOPICS.map(({ id, title, kind, sources }) => ({ id, title, kind, sources }));
/** Topic (index item) that contains a given source guide. */
export const TOPIC_BY_SOURCE = new Map(INDEX.flatMap((t) => t.sources.map((s) => [`${s.site}:${s.slug}`, t] as const)));
/** Back-compat for callers that look up by Garmoth slug. */
export const PREMADE: Record<string, Topic> = Object.fromEntries(TOPICS.map((t) => [t.id, t]));

// ------------------------------------------------------------------ list entries (topics + live Garmoth guides not covered by one)
export interface Entry { id: string; title: string; desc: string; kind: GuideKind; sources: SourceRef[]; topic: Topic | null; modified: string; outdated: boolean }
export function buildEntries(live: GuideMeta[]): Entry[] {
  const liveBy = new Map(live.map((g) => [g.slug, g]));
  const out: Entry[] = INDEX.map((ix) => {
    const t = TOPIC_BY_ID.get(ix.id) ?? null;
    const sources = t?.sources ?? ix.sources;
    const outdated = !!t && sources.some((s) => s.site === "garmoth" && liveBy.has(s.slug) && liveBy.get(s.slug)!.modified.slice(0, 19) !== s.modified.slice(0, 19));
    const sites = sources.length > 1 ? [...new Set(sources.map((s) => (s.site === "garmoth" ? "Garmoth" : "BD Foundry")))].join(" + ") : (liveBy.get(sources[0]?.slug)?.desc ?? "");
    return { id: ix.id, title: t?.title ?? ix.title, desc: t?.brief.summary || sites, kind: t?.kind ?? ix.kind, sources, topic: t, modified: sources.map((s) => s.modified).sort().at(-1) ?? "", outdated };
  });
  for (const g of live) {
    if (TOPIC_BY_SOURCE.has(`garmoth:${g.slug}`) || g.category === "private") continue;
    out.push({
      id: `garmoth:${g.slug}`, title: g.title, desc: g.desc || g.category, kind: guideKind(g), topic: null, modified: g.modified, outdated: false,
      sources: [{ site: "garmoth", slug: g.slug, title: g.title, url: g.url, modified: g.modified, category: g.category }],
    });
  }
  return out;
}
export const entryKind = (e: Entry) => e.kind;

// ------------------------------------------------------------------ persisted UI + your own AI sheets (bdc:mechanics)
export interface CachedBrief { brief: Brief; engine: string; at: number }
interface MechState {
  slug: string; search: string; filter: "boss" | "grind" | "other" | "all"; mode: "brief" | "full"; fullSource: number;
  briefs: Record<string, CachedBrief>; // `${v}|${entryId}|${modified}|${engine}`
  set: (p: Partial<Omit<MechState, "set" | "putBrief">>) => void;
  putBrief: (key: string, b: CachedBrief) => void;
}
export const useMech = create<MechState>()(persisted<MechState>("mechanics")((set, get) => ({
  slug: "", search: "", filter: "boss", mode: "brief", fullSource: 0, briefs: {},
  set: (p) => set(p),
  putBrief: (key, b) => {
    const all = { ...get().briefs, [key]: b };
    const keys = Object.keys(all).sort((a, z) => all[z].at - all[a].at);
    set({ briefs: Object.fromEntries(keys.slice(0, 120).map((k) => [k, all[k]])) });
  },
})));
export const briefKey = (id: string, modified: string, engine: string) => `${BRIEF_VERSION}|${id}|${(modified ?? "").slice(0, 19)}|${engine}`;

// ------------------------------------------------------------------ guide documents
export async function loadGuides(force = false): Promise<{ guides: GuideMeta[]; stale: boolean }> {
  const d = await trpc<any>("guide.getGuides", undefined, { force });
  const out: GuideMeta[] = [];
  for (const cat of d?.guides ?? []) for (const g of cat?.guides ?? []) {
    out.push({ slug: g.slug, title: g.title ?? g.slug, desc: g.desc ?? "", description: g.description ?? "", category: cat.category ?? "", modified: g.modified_at ?? g.published_at ?? "", img: g.img ?? null, url: `${SITE}/guides/post/${g.slug}` });
  }
  return { guides: out, stale: false };
}
const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
export async function loadDoc(site: Site, slug: string, force = false): Promise<FullGuide> {
  if (site === "foundry") {
    const p = (await getJson<any[]>(`${WP}/posts?slug=${encodeURIComponent(slug)}&_fields=title,content,modified,excerpt`, { ttl: 3 * 86400, force }))[0];
    if (!p) throw new Error("Guide not found on Black Desert Foundry");
    return { site, slug, title: decode(p.title?.rendered ?? slug), author: "BD Foundry", html: p.content?.rendered ?? "", modified: p.modified ?? "", desc: "", url: foundryUrl(slug), category: "BD Foundry" };
  }
  const g = await trpc<any>("guide.getGuide", { slug }, { ttl: 3 * 86400, force });
  return { site, slug, title: g?.title ?? slug, author: g?.name ?? "", html: g?.text ?? "", modified: g?.modified_at ?? "", desc: g?.desc ?? "", url: garmothUrl(slug), category: g?.category?.name ?? "" };
}

/** All source documents of an entry joined into one text (with a heading per source). */
export const entryText = (docs: FullGuide[]) => docs.map((d) => (docs.length > 1 ? `## Source: ${d.site === "garmoth" ? "Garmoth" : "BD Foundry"}: ${d.title}\n` : "") + guideText(d.html)).join("\n");

/** Best sheet for an entry: the one shipped with the app › rule-based extract of the live guide.
 *  (Cheat sheets are condensed by the developer with scripts/precondense-guides.mjs and ship with each release.) */
export function cachedBrief(e: Entry, docs: FullGuide[] | null): CachedBrief & { key: string; premade?: boolean; outdated?: boolean } {
  const briefs = useMech.getState().briefs;
  if (e.topic) return { key: `premade|${e.id}`, brief: e.topic.brief, engine: e.topic.model, at: Date.parse(e.topic.at), premade: true, outdated: e.outdated };
  const key = briefKey(e.id, e.modified, "rules");
  return { key, ...(briefs[key] ?? { brief: docs ? heuristicBrief(e.title, entryText(docs)) : { summary: "", difficulty: "Unknown", requirements: [], access: [], encounters: [], tips: [], rewards: [] }, engine: "rules", at: Date.now() }) };
}
