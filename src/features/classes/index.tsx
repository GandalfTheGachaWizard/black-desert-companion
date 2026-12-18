import { useEffect, useMemo, useState } from "react";
import { ExternalLink, PlayCircle, RefreshCw, Swords, Shield } from "lucide-react";
import { create } from "zustand";
import { Card, Checkbox, Chip, Empty, ErrorBox, Loading, PageHeader, Pill, RemoteImg, SearchInput, SourceNote, cx } from "@/components/ui";
import { persisted } from "@/store/persist";
import { getText } from "@/services/http";
import { ClassIcon } from "./ClassIcon";
import { openUrl } from "@/services/platform";
import { setParams, useRoute } from "@/app/router";
import { ago } from "@/lib/format";
import { CLASSES } from "@/features/character/logic";
import { useActiveCharacter } from "@/features/character/api";
import { classUrl, parseGuide, parseSpecs, pvpUrl, SPEC_TO_GARMOTH, type Block, type Guide, type Rich, type Spec } from "./parse";
import { loadTiers, placements, popularity, SPEC_LABEL, useTiers } from "./tiers";

interface ClassesState {
  slug: string; spec: Record<string, string>; pvp: boolean; changelog: boolean; search: string;
  set: (p: Partial<Omit<ClassesState, "set">>) => void;
}
const useClasses = create<ClassesState>()(persisted<ClassesState>("classes")((set) => ({ slug: "", spec: {}, pvp: false, changelog: false, search: "", set: (p) => set(p) })));


export default function ClassesPage() {
  const st = useClasses();
  const route = useRoute();
  const main = useActiveCharacter();
  // default: the main character's class
  const slug = st.slug || CLASSES.find((c) => c.paId === main?.paId)?.slug || "warrior";
  const cls = CLASSES.find((c) => c.slug === slug) ?? CLASSES[0];
  useEffect(() => {
    if (route.params.class && CLASSES.some((c) => c.slug === route.params.class)) st.set({ slug: route.params.class });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params.class]);
  useEffect(() => void loadTiers(), []);

  const [specs, setSpecs] = useState<{ slug: string; list: Spec[]; error: string | null; stale: boolean } | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setSpecs(null);
    getText(classUrl(slug), { ttl: 7 * 86400, force: nonce > 0 })
      .then((r) => live && setSpecs({ slug, list: parseSpecs(r.body, slug), error: null, stale: r.stale }))
      .catch((e) => live && setSpecs({ slug, list: [], error: String(e?.message ?? e), stale: false }));
    return () => { live = false; };
  }, [slug, nonce]);

  const specList = specs?.slug === slug ? specs.list : [];
  const mainSpec = main && main.paId === cls.paId ? ({ awak: "awakening", succ: "succession", asc: "ascension" } as Record<string, string>)[main.spec] : undefined;
  const specKey = st.spec[slug] && specList.some((s) => s.key === st.spec[slug]) ? st.spec[slug] : specList.find((s) => s.key === mainSpec)?.key ?? specList[0]?.key;
  const spec = specList.find((s) => s.key === specKey);
  const url = spec ? (st.pvp ? pvpUrl(spec.url) : spec.url) : null;

  const [guide, setGuide] = useState<{ url: string; g: Guide | null; error: string | null; at: number; stale: boolean } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    setGuide(null);
    getText(url, { ttl: 2 * 86400, force: nonce > 0 })
      .then((r) => live && setGuide({ url, g: parseGuide(r.body, url), error: null, at: r.fetchedAt * 1000, stale: r.stale }))
      .catch((e) => live && setGuide({ url, g: null, error: String(e?.message ?? e), at: 0, stale: false }));
    return () => { live = false; };
  }, [url, nonce]);

  const list = useMemo(() => {
    const t = st.search.trim().toLowerCase();
    return CLASSES.filter((c) => !t || c.name.toLowerCase().includes(t)).sort((a, b) => a.name.localeCompare(b.name));
  }, [st.search]);

  return (
    <div className="flex h-full min-h-[640px] flex-col">
      <PageHeader title="Class Guides" subtitle="PvE and PvP rotations from BDO Class Hub, with Garmoth's community tier placement.">
        <button type="button" className="btn" onClick={() => { setNonce((n) => n + 1); void loadTiers(true); }}><RefreshCw size={14} />Refresh</button>
      </PageHeader>
      <div className="grid min-h-0 flex-1 grid-cols-[220px_minmax(0,1fr)] gap-4">
        <Card className="min-h-0" bodyClass="flex min-h-0 flex-col gap-2 p-2">
          <SearchInput value={st.search} onChange={(v) => st.set({ search: v })} placeholder="Search class…" />
          <div className="min-h-0 flex-1 overflow-auto">
            {list.map((c) => (
              <button key={c.slug} type="button" onClick={() => { st.set({ slug: c.slug }); setParams({ class: c.slug }); }}
                className={cx("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-elevated", c.slug === slug && "bg-gold-tint text-gold-hi")}>
                <ClassIcon paId={c.paId} size={20} />{c.name}{main?.paId === c.paId && <span className="ml-auto text-[10.5px] text-gold">main</span>}
              </button>
            ))}
          </div>
        </Card>
        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ClassIcon paId={cls.paId} size={30} />
            <h2 className="title-display text-[22px] font-semibold text-gold-hi">{cls.name}</h2>
            <div className="ml-3 flex flex-wrap gap-1.5">
              {specList.length > 1 && specList.map((s) => <Pill key={s.key} on={s.key === specKey} onClick={() => st.set({ spec: { ...st.spec, [slug]: s.key } })}>{s.name}</Pill>)}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Pill on={!st.pvp} onClick={() => st.set({ pvp: false })}><Swords size={13} />PvE</Pill>
              <Pill on={st.pvp} onClick={() => st.set({ pvp: true })}><Shield size={13} />PvP</Pill>
              <Checkbox checked={st.changelog} onChange={(v) => st.set({ changelog: v })} label="Change log" />
              {url && <button type="button" className="btn h-8" onClick={() => openUrl(url)}><ExternalLink size={14} />Class Hub</button>}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto pr-1">
            {specs?.error && specs.slug === slug ? <ErrorBox error={specs.error} onRetry={() => setNonce((n) => n + 1)} />
              : !guide ? <Card><Loading label="Loading guide…" /></Card>
              : guide.error ? <ErrorBox error={guide.error} onRetry={() => setNonce((n) => n + 1)} />
              : guide.g && <GuideView g={guide.g} paId={cls.paId} gid={cls.gid} spec={spec ? SPEC_TO_GARMOTH[spec.key] ?? "" : ""} pvp={st.pvp} changelog={st.changelog} />}
          </div>
          {guide?.g && <SourceNote stale={guide.stale}>BDO Class Hub ({ago(guide.at)}) · tier lists & popularity: Garmoth</SourceNote>}
        </div>
      </div>
    </div>
  );
}

function GuideView({ g, paId, gid, spec, pvp, changelog }: { g: Guide; paId: number; gid: number; spec: string; pvp: boolean; changelog: boolean }) {
  const sections = g.sections.filter((s) => changelog || !s.blocks.some((b) => b.type === "changelog"));
  return (
    <div className="space-y-4">
      <Card hero bodyClass="space-y-2">
        <div className="title-display text-[18px] font-semibold text-gold-hi">{g.title}</div>
        {g.stats.length > 0 && <div className="flex flex-wrap gap-1.5">{g.stats.map(([k, v]) => <Chip key={k} tone="gold">{k}: {v}</Chip>)}</div>}
        {g.experts.length > 0 && <div className="text-[12.5px] text-ink-2">Guide by {g.experts.map((e) => <span key={e.name}><b className="text-ink">{e.name}</b>{e.why ? ` (${e.why})` : ""} </span>)}</div>}
      </Card>
      {!pvp && <Performance paId={paId} gid={gid} spec={spec} />}
      {sections.map((s, i) => (
        <Card key={s.id || i} title={<span>{s.kicker && <span className="mr-2 text-[11px] text-gold/70">{s.kicker.toUpperCase()}</span>}{s.title}</span>} bodyClass="space-y-4">
          {s.blocks.map((b, j) => <BlockView key={j} b={b} />)}
        </Card>
      ))}
      {!sections.length && <Card><Empty title="Nothing published here yet">BDO Class Hub has no {pvp ? "PvP" : "PvE"} guide for this spec yet.</Empty></Card>}
    </div>
  );
}

function Performance({ paId, gid, spec }: { paId: number; gid: number; spec: string }) {
  const t = useTiers();
  const pl = placements(t.lists, paId, spec);
  const pop = popularity(t.pop, gid, spec);
  if (t.loading && !t.loaded) return <Card title="Overall PvE performance"><Loading label="Loading Garmoth tier lists…" /></Card>;
  if (!pl.length && !pop.length) return null;
  return (
    <Card title="Overall PvE performance" actions={<span className="text-[11px] text-ink-3">Garmoth featured tier lists</span>} bodyClass="space-y-3">
      {pl.length > 0 && (
        <div className="space-y-1.5">
          {pl.map((p, i) => (
            <div key={i} className="flex items-start gap-3 text-[13px]">
              <span className="w-28 shrink-0"><b style={{ color: p.color || undefined }}>{p.tier}</b> <span className="text-ink-3">{p.index + 1}/{p.of}</span>{!spec && <span className="text-ink-3"> {SPEC_LABEL[p.spec] ?? p.spec}</span>}</span>
              <button type="button" className="min-w-0 flex-1 text-left hover:text-gold-hi" onClick={() => openUrl(p.list.url)}>
                <span className="truncate">{p.list.title}</span>{p.note && <div className="text-[12px] text-ink-3">{p.note}</div>}
              </button>
            </div>
          ))}
        </div>
      )}
      {pop.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-2 text-[12.5px]">
          <span className="text-ink-2">Grind popularity (last month):</span>
          {pop.map((r) => <span key={r.spec}><b>#{r.rank}</b> of {r.of} · {r.specName} · {(r.share * 100).toFixed(1)}% of grind hours · <span className={(r.deltaPct ?? 0) >= 0 ? "text-good" : "text-bad"}>{(r.deltaPct ?? 0) >= 0 ? "+" : ""}{(r.deltaPct ?? 0).toFixed(1)}%</span></span>)}
        </div>
      )}
    </Card>
  );
}

const R = ({ r }: { r: Rich }) => <>{r.map((x, i) => (x.b ? <b key={i} className="text-ink">{x.t}</b> : <span key={i}>{x.t}</span>))}</>;

function BlockView({ b }: { b: Block }) {
  switch (b.type) {
    case "chain":
      return (
        <div>
          {b.title && <div className="mb-1.5 font-semibold text-gold-hi">{b.title}</div>}
          <ol className="space-y-1">
            {b.steps.map((st, i) => (
              <li key={i} className="flex items-center gap-2.5 rounded-md px-1.5 py-1 hover:bg-elevated/60">
                {st.keys ? <><span className="num w-5 shrink-0 text-right text-[11px] text-ink-3">{i + 1}.</span><kbd className="shrink-0 rounded border border-gold/40 bg-[#2b2718] px-1.5 py-0.5 font-mono text-[11.5px] text-[#f6e3b4]">{st.keys}</kbd></> : null}
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  {st.skills.map((sk, k) => (
                    <span key={k} className="inline-flex items-center gap-1.5">
                      {k > 0 && <span className="text-ink-3">›</span>}
                      <RemoteImg src={sk.icon} className="size-7 rounded" />
                      <span className="font-medium">{sk.name}</span>
                      {sk.fx.map((f) => <Chip key={f} tone="good">{f}</Chip>)}
                    </span>
                  ))}
                  {st.extra && <span className="text-[12px] text-ink-2">{st.extra}</span>}
                  {st.tags.map((t) => <Chip key={t} tone="warn">{t}</Chip>)}
                </div>
              </li>
            ))}
          </ol>
          {b.note.length > 0 && <p className="mt-1.5 text-[12.5px] italic text-ink-2"><R r={b.note} /></p>}
        </div>
      );
    case "notes":
      return <div><div className="mb-1 font-semibold text-gold-hi">{b.title}</div><ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">{b.items.map((x, i) => <li key={i}><R r={x} /></li>)}</ul></div>;
    case "addons":
      return (
        <div className="grid grid-cols-2 gap-2 max-[1300px]:grid-cols-1">
          {b.items.map((a, i) => (
            <div key={i} className="flex gap-3 rounded-md border border-line bg-frame/50 p-2.5">
              <RemoteImg src={a.icon} className="size-10 shrink-0 rounded" />
              <div className="min-w-0">
                <div className="font-semibold">{a.name}</div>
                {a.effects.map(([l, v], k) => <div key={k} className="text-[12.5px]"><span className="text-ink-2">{l}</span> <span className="text-good">{v}</span></div>)}
              </div>
            </div>
          ))}
        </div>
      );
    case "video":
      return (
        <button type="button" onClick={() => openUrl(b.url)} className="group relative block w-full max-w-md overflow-hidden rounded-md border border-line">
          {b.thumb ? <RemoteImg src={b.thumb} className="aspect-video w-full object-cover opacity-80 group-hover:opacity-100" /> : <div className="aspect-video w-full bg-elevated" />}
          <span className="absolute inset-0 flex items-center justify-center gap-2 font-semibold text-white"><PlayCircle size={34} className="text-gold-hi" />Watch on YouTube</span>
        </button>
      );
    case "changelog":
      return (
        <div className="space-y-3">
          {b.entries.slice(0, 8).map((e, i) => (
            <div key={i}>
              <div className="flex items-center gap-2 font-semibold text-gold-hi">{e.date}{e.source && <button type="button" className="text-[11.5px] font-normal text-ink-3 hover:text-gold" onClick={() => openUrl(e.source)}>patch notes ↗</button>}</div>
              <ul className="mt-1 space-y-1 text-[13px]">
                {e.items.map((it, k) => (
                  <li key={k} className="flex gap-2">
                    <Chip tone={it.tag === "PvE" ? "good" : it.tag === "PvP" ? "bad" : undefined}>{it.tag || "All"}</Chip>
                    <span className="text-ink-2"><R r={it.text} />{it.scope && <span className="text-ink-3"> ({it.scope})</span>}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {b.entries.length > 8 && <div className="text-[12px] text-ink-3">{b.entries.length - 8} older entries on BDO Class Hub.</div>}
        </div>
      );
    case "soon":
      return <div className="text-ink-2">Coming soon on BDO Class Hub.</div>;
    case "text":
      return <p className="text-[13px] text-ink-2"><R r={b.rich} /></p>;
  }
}
