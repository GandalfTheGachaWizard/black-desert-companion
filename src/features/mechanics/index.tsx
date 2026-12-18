import { useEffect, useMemo, type ReactNode, type MouseEvent } from "react";
import { AlertTriangle, BookOpen, Coins, ExternalLink, Map as MapIcon, Shield, Skull, Sparkles, Swords } from "lucide-react";
import { Card, Chip, Empty, ErrorBox, Loading, PageHeader, Pill, SearchInput, SourceNote, cx } from "@/components/ui";
import { imgSrc } from "@/services/http";
import { openUrl } from "@/services/platform";
import { setParams, useRoute } from "@/app/router";
import { useAsync } from "@/lib/hooks";
import type { Brief } from "./condense";
import { buildEntries, cachedBrief, INDEX, loadDoc, loadGuides, TOPIC_BY_SOURCE, useMech, type Entry, type FullGuide } from "./data";
import type { SourceRef } from "./topics";

const DIFF_TONE: Record<string, "good" | "warn" | "bad" | undefined> = { Easy: "good", Medium: "warn", Hard: "bad", "Very hard": "bad" };
const siteName = (s: SourceRef["site"]) => (s === "garmoth" ? "Garmoth" : "BD Foundry");
const KindIcon = ({ kind, size = 15, className }: { kind: Entry["kind"]; size?: number; className?: string }) =>
  kind === "boss" ? <Skull size={size} className={className} /> : kind === "grind" ? <Swords size={size} className={className} /> : <BookOpen size={size} className={className} />;
/** Entry id for a linked guide (its merged topic when there is one). */
const entryIdFor = (site: SourceRef["site"], slug: string) => TOPIC_BY_SOURCE.get(`${site}:${slug}`)?.id ?? `${site}:${slug}`;

export default function MechanicsPage() {
  const st = useMech();
  const route = useRoute();
  const guides = useAsync((force) => loadGuides(force), []);
  useEffect(() => {
    const g = route.params.guide;
    if (g) st.set({ slug: g.includes(":") || INDEX.some((x) => x.id === g) ? g : entryIdFor("garmoth", g) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params.guide]);

  // live Garmoth list adds guides that have no bundled sheet yet; offline, the bundled topics still work
  const entries = useMemo(() => buildEntries(guides.data?.guides ?? []), [guides.data]);
  const list = useMemo(() => {
    const t = st.search.trim().toLowerCase();
    return entries
      .filter((e) => st.filter === "all" || e.kind === st.filter || e.id === st.slug)
      .filter((e) => !t || `${e.title} ${e.desc} ${e.sources.map((s) => s.title).join(" ")}`.toLowerCase().includes(t))
      .sort((a, b) => b.sources.length - a.sources.length || (b.modified ?? "").localeCompare(a.modified ?? ""));
  }, [entries, st.search, st.filter, st.slug]);
  const sel = entries.find((e) => e.id === st.slug) ?? list[0] ?? null;
  const counts = useMemo(() => ({ boss: entries.filter((e) => e.kind === "boss").length, grind: entries.filter((e) => e.kind === "grind").length, other: entries.filter((e) => e.kind === "other").length }), [entries]);

  return (
    <div className="flex h-full min-h-[640px] flex-col">
      <PageHeader title="Guides" subtitle="Garmoth and Black Desert Foundry guides as one-screen cheat sheets; guides about the same boss or zone are merged into one." >
      </PageHeader>
      <div className="grid min-h-0 flex-1 grid-cols-[310px_minmax(0,1fr)] gap-4 max-[1300px]:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="min-h-0" bodyClass="flex min-h-0 flex-col gap-2 p-2">
          <SearchInput value={st.search} onChange={(v) => st.set({ search: v })} placeholder="Search bosses, zones, gear…" />
          <div className="flex flex-wrap gap-1.5 whitespace-nowrap">
            <Pill on={st.filter === "boss"} onClick={() => st.set({ filter: "boss" })}>Bosses <span className="text-ink-3">{counts.boss}</span></Pill>
            <Pill on={st.filter === "grind"} onClick={() => st.set({ filter: "grind" })}>Zones <span className="text-ink-3">{counts.grind}</span></Pill>
            <Pill on={st.filter === "other"} onClick={() => st.set({ filter: "other" })}>Other <span className="text-ink-3">{counts.other}</span></Pill>
            <Pill on={st.filter === "all"} onClick={() => st.set({ filter: "all" })}>All</Pill>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {guides.loading && !entries.length ? <Loading /> : list.map((e) => (
              <button key={e.id} type="button" onClick={() => { st.set({ slug: e.id, fullSource: 0 }); setParams({ guide: e.id }); }}
                className={cx("flex w-full gap-2 rounded-md px-2 py-1.5 text-left hover:bg-elevated", e.id === sel?.id && "bg-gold-tint")}>
                <KindIcon kind={e.kind} className="mt-0.5 shrink-0 text-gold/70" />
                <div className="min-w-0 flex-1">
                  <div className={cx("truncate text-[13px]", e.id === sel?.id && "text-gold-hi")}>{e.title}</div>
                  <div className="flex items-center gap-1 truncate text-[11px] text-ink-3">
                    {e.topic && <Sparkles size={10} className="shrink-0 text-gold" />}
                    {e.sources.length > 1 ? <span className="shrink-0 text-gold/80">{e.sources.length} guides merged ·</span> : <span className="shrink-0">{siteName(e.sources[0].site)}{e.desc ? " ·" : ""}</span>}
                    <span className="truncate">{e.desc}</span>
                  </div>
                </div>
              </button>
            ))}
            {guides.error && !entries.length && <ErrorBox error={guides.error} onRetry={() => guides.reload(true)} />}
            {entries.length > 0 && !list.length && <Empty title="No guide matches" />}
          </div>
        </Card>
        <div className="min-h-0 overflow-auto pr-1">{sel ? <GuidePane key={sel.id} e={sel} /> : <Card><Empty title="Pick a guide" /></Card>}</div>
      </div>
      <SourceNote>Guides: Garmoth (garmoth.com/guides) and Black Desert Foundry (blackdesertfoundry.com) · <Sparkles size={10} className="inline text-gold" /> = pre-made cheat sheet shipped with the app (condensed with a local model, only from the guides' own text)</SourceNote>
    </div>
  );
}

function GuidePane({ e }: { e: Entry }) {
  const st = useMech();
  useMech((s) => s.briefs); // re-render when a cached extract lands
  // documents are only needed for the full view and for guides without a pre-made sheet
  const needDocs = !e.topic || st.mode === "full";
  const docs = useAsync((force) => (needDocs ? Promise.all(e.sources.map((s) => loadDoc(s.site, s.slug, force))) : Promise.resolve(null)), [e.id, needDocs]);
  const cb = cachedBrief(e, docs.data ?? null);
  const noSheet = !e.topic && !docs.data;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Pill on={st.mode === "brief"} onClick={() => st.set({ mode: "brief" })}><Sparkles size={13} />Cheat sheet</Pill>
        <Pill on={st.mode === "full"} onClick={() => st.set({ mode: "full" })}><BookOpen size={13} />Full guide{e.sources.length > 1 ? "s" : ""}</Pill>
        <span className="ml-2 text-[12px] text-ink-3">
          {cb.premade ? (cb.outdated ? "Pre-made sheet (a source guide changed since; refreshed with the next app update)" : e.sources.length > 1 ? `Pre-made sheet merged from ${e.sources.length} guides` : "Pre-made cheat sheet")
            : "Rule-based extract (no pre-made sheet yet; the full guide has everything)"}
        </span>
      </div>
      <Sources e={e} />
      {st.mode === "full" ? (docs.loading && !docs.data ? <Card><Loading label="Loading guide…" /></Card> : docs.error ? <ErrorBox error={docs.error} onRetry={() => docs.reload(true)} /> : docs.data ? <FullView docs={docs.data} /> : null)
        : noSheet ? (docs.error ? <ErrorBox error={docs.error} onRetry={() => docs.reload(true)} /> : <Card><Loading label="Loading guide…" /></Card>)
        : <Sheet e={e} b={cb.brief} />}
    </div>
  );
}

function Sources({ e }: { e: Entry }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
      <span className="text-ink-3">Sources:</span>
      {e.sources.map((s) => (
        <button key={`${s.site}:${s.slug}`} type="button" onClick={() => openUrl(s.url)} title={`Open on ${siteName(s.site)}`}
          className="inline-flex items-center gap-1 rounded-full border border-line bg-elevated px-2 py-0.5 hover:border-gold/60 hover:text-gold-hi">
          <span className={s.site === "garmoth" ? "text-gold" : "text-info"}>{siteName(s.site)}</span>
          <span className="max-w-[260px] truncate">{s.title}</span>
          {s.modified && <span className="text-ink-3">{s.modified.slice(0, 10)}</span>}
          <ExternalLink size={11} className="text-ink-3" />
        </button>
      ))}
    </div>
  );
}

function Bullets({ items, icon }: { items: string[]; icon: ReactNode }) {
  return <ul className="space-y-1.5">{items.map((m, i) => <li key={i} className="flex gap-2 text-[13px]"><span className="mt-0.5 shrink-0 text-gold/70">{icon}</span><span>{m}</span></li>)}</ul>;
}

const SECTION = { boss: "Encounters & mechanics", grind: "Zones & rotation", other: "Key points" } as const;

function Sheet({ e, b }: { e: Entry; b: Brief }) {
  const kind = e.kind;
  return (
    <div className="space-y-4">
      <Card hero bodyClass="space-y-2">
        <h2 className="title-display text-[22px] font-semibold text-gold-hi">{e.title}</h2>
        {b.summary && <p>{b.summary}</p>}
        <div className="flex flex-wrap gap-1.5">
          <Chip tone={DIFF_TONE[b.difficulty]}>Difficulty: {b.difficulty}</Chip>
          <Chip>{b.encounters.length} {kind === "boss" ? "encounters" : kind === "grind" ? "zones" : "sections"}</Chip>
          {e.modified && <Chip>Newest source {e.modified.slice(0, 10)}</Chip>}
          {e.sources.length > 1 && <Chip tone="info">{e.sources.length} guides merged</Chip>}
        </div>
      </Card>
      {(b.requirements.length > 0 || b.access.length > 0) && (
        <div className="grid grid-cols-2 gap-4">
          {b.requirements.length > 0 && <Card title="Requirements"><Bullets items={b.requirements} icon={<Shield size={13} />} /></Card>}
          {b.access.length > 0 && <Card title="Access & limits"><Bullets items={b.access} icon={<MapIcon size={13} />} /></Card>}
        </div>
      )}
      {b.encounters.length > 0 && (
        <>
          <div className="section-label">{SECTION[kind]}</div>
          <div className="grid grid-cols-2 gap-4 max-[1250px]:grid-cols-1">
            {b.encounters.map((enc, i) => (
              <Card key={i} title={<span className="flex items-center gap-2"><KindIcon kind={kind} />{enc.name}</span>} bodyClass="space-y-2">
                <Bullets items={enc.mechanics} icon={<Sparkles size={12} />} />
                {enc.danger && <div className="flex gap-2 rounded-md border border-bad/40 bg-bad/10 p-2 text-[13px] font-semibold text-bad"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{enc.danger}</div>}
              </Card>
            ))}
          </div>
        </>
      )}
      {(b.tips.length > 0 || b.rewards.length > 0) && (
        <div className="grid grid-cols-2 gap-4">
          {b.tips.length > 0 && <Card title="Tips"><Bullets items={b.tips} icon={<Sparkles size={13} />} /></Card>}
          {b.rewards.length > 0 && <Card title="Rewards"><Bullets items={b.rewards} icon={<Coins size={13} />} /></Card>}
        </div>
      )}
      {!b.encounters.length && !b.requirements.length && <Card><Empty title="Nothing to condense">This guide has little mechanic text; open the full guide.</Empty></Card>}
      <div className="text-[11px] text-ink-3">Condensed from the source guide{e.sources.length > 1 ? "s" : ""} above. Open “Full guide” for images and exact wording.</div>
    </div>
  );
}

// ------------------------------------------------------------------ full guide (sanitised HTML)
const SAFE = new Set(["p", "br", "b", "strong", "i", "em", "u", "s", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "table", "thead", "tbody", "tr", "td", "th", "blockquote", "code", "pre", "hr", "span", "div", "a", "img", "figure", "figcaption", "sup", "sub"]);
const DROP = new Set(["script", "style", "iframe", "object", "embed", "form", "input", "button", "svg", "link", "meta", "noscript"]);
const BOX: Record<string, string> = { green: "gbox-good", red: "gbox-bad", yellow: "gbox-warn" };

/** Whitelist tags/attributes; images through the caching proxy; links open in the browser; videos become links. */
export function sanitize(html: string, base: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild!;
  const walk = (el: Element) => {
    for (const c of [...el.children]) {
      const tag = c.tagName.toLowerCase();
      if (tag === "iframe") {
        const src = c.getAttribute("src") ?? "";
        const a = doc.createElement("a");
        a.setAttribute("data-href", src.replace(/^\/\//, "https://"));
        a.textContent = "▶ video";
        c.replaceWith(a);
        continue;
      }
      if (DROP.has(tag)) { c.remove(); continue; }
      walk(c);
      if (!SAFE.has(tag)) { c.replaceWith(...c.childNodes); continue; }
      const cls = c.getAttribute("class") ?? "";
      const box = cls.match(/info-box-(green|red|yellow)/)?.[1];
      const keep: Record<string, string> = {};
      if (tag === "img") {
        const src = c.getAttribute("src");
        if (!src) { c.remove(); continue; }
        keep.src = imgSrc(new URL(src, base).href) ?? "";
        keep.alt = c.getAttribute("alt") ?? "";
        keep.loading = "lazy";
      } else if (tag === "a") {
        const href = c.getAttribute("href") ?? "";
        const abs = href ? new URL(href, base).href : "";
        const g = abs.match(/garmoth\.com\/guides\/post\/([a-z0-9-]+)/i)?.[1];
        const f = abs.match(/blackdesertfoundry\.com\/([a-z0-9-]+)\/?(?:#.*)?$/i)?.[1];
        const inner = g ? entryIdFor("garmoth", g) : f && TOPIC_BY_SOURCE.has(`foundry:${f}`) ? entryIdFor("foundry", f) : null;
        if (inner) keep["data-guide"] = inner; else if (/^https?:/.test(abs)) keep["data-href"] = abs;
      } else if (tag === "td" || tag === "th") {
        for (const a of ["colspan", "rowspan"]) if (c.getAttribute(a)) keep[a] = c.getAttribute(a)!;
      }
      if (box) keep.class = BOX[box];
      for (const a of [...c.attributes]) c.removeAttribute(a.name);
      for (const [k, v] of Object.entries(keep)) c.setAttribute(k, v);
    }
  };
  walk(root);
  return root.innerHTML;
}

function FullView({ docs }: { docs: FullGuide[] }) {
  const st = useMech();
  const i = Math.min(st.fullSource, docs.length - 1);
  const g = docs[i];
  const html = useMemo(() => sanitize(g.html, g.url), [g]);
  const onClick = (ev: MouseEvent<HTMLDivElement>) => {
    const a = (ev.target as HTMLElement).closest("a");
    if (!a) return;
    ev.preventDefault();
    const inner = a.getAttribute("data-guide");
    if (inner) { st.set({ slug: inner, mode: "brief", fullSource: 0 }); setParams({ guide: inner }); return; }
    const href = a.getAttribute("data-href");
    if (href) openUrl(href);
  };
  return (
    <Card hero bodyClass="p-6">
      {docs.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {docs.map((d, k) => <Pill key={k} on={k === i} onClick={() => st.set({ fullSource: k })}><span className={d.site === "garmoth" ? "text-gold" : "text-info"}>{siteName(d.site)}</span> {d.title}</Pill>)}
        </div>
      )}
      <h2 className="title-display text-[22px] font-semibold text-gold-hi">{g.title}</h2>
      <p className="mb-4 mt-1 text-[12.5px] text-ink-3">{siteName(g.site)}{g.desc ? ` · ${g.desc}` : ""}{g.author ? ` · by ${g.author}` : ""}{g.modified ? ` · updated ${g.modified.slice(0, 10)}` : ""}</p>
      {/* sanitised by sanitize(): whitelisted tags, no attributes except img src/alt and link data-* */}
      <div className="guide-html" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
    </Card>
  );
}