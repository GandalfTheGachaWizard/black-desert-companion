// Pre-condense every guide from Garmoth AND Black Desert Foundry into cheat sheets with a local Ollama model.
// Guides about the same content (e.g. Garmoth's and Foundry's Black Shrine guides) are merged into ONE topic sheet:
// each source is condensed separately (cached per source version), then a merge pass combines them.
// Resumable: finished sources/topics are reused while their guide's "modified" date and the model are unchanged.
// Usage: node scripts/precondense-guides.mjs [--model=qwen3.8-27b-local:latest] [--only=topicId,topicId] [--list] [--force]
//   → src/data/guide-briefs.json   (per-source cache: .cache/guide-parts.json)
// curl is used on purpose (Garmoth's Cloudflare rejects Node's TLS fingerprint); Ollama is called with fetch.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { chunks, clean, guideKind, guideText, merge, promptFor, SCHEMA } from "../src/features/mechanics/condense.ts";
import { FOUNDRY_SKIP_CATEGORIES, MERGES, foundryUrl, garmothUrl } from "../src/features/mechanics/topics.ts";
import { relatedGuides, spotRows, isDead } from "../src/features/grind/logic.ts";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const s = a.replace(/^--/, ""); const i = s.indexOf("="); return i < 0 ? [s, "1"] : [s.slice(0, i), s.slice(i + 1)]; }));
const OUT = "src/data/guide-briefs.json", PARTS = ".cache/guide-parts.json";
const MODEL = args.model ?? "qwen3.8-27b-local:latest";
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const get = (u) => execFileSync("curl", ["-sfL", "--compressed", "-A", UA, u], { maxBuffer: 64 << 20 }).toString();
const getJson = (u) => JSON.parse(get(u));
const trpc = (proc, input) => getJson(`https://garmoth.com/api/trpc/${proc}${input ? `?input=${encodeURIComponent(JSON.stringify(input))}` : ""}`).result.data;
const WP = "https://www.blackdesertfoundry.com/wp-json/wp/v2";
const decode = (s) => String(s ?? "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

// ------------------------------------------------------------------ source lists
const garmoth = trpc("guide.getGuides").guides
  .flatMap((c) => c.guides.map((g) => ({ site: "garmoth", slug: g.slug, title: g.title, desc: g.desc ?? "", category: c.category, modified: g.modified_at ?? g.published_at ?? "", url: garmothUrl(g.slug) })))
  .filter((g) => g.category !== "private");
const foundry = [];
for (let page = 1; page < 10; page++) {
  let batch;
  try { batch = getJson(`${WP}/posts?categories=8&per_page=100&page=${page}&_fields=id,slug,title,modified,categories`); } catch { break; }
  if (!Array.isArray(batch) || !batch.length) break;
  for (const p of batch) {
    if (p.categories.some((c) => FOUNDRY_SKIP_CATEGORIES.has(c))) continue;
    foundry.push({ site: "foundry", slug: p.slug, title: decode(p.title?.rendered), desc: "", category: "BD Foundry", modified: p.modified ?? "", url: foundryUrl(p.slug) });
  }
}
const bySite = { garmoth: new Map(garmoth.map((g) => [g.slug, g])), foundry: new Map(foundry.map((g) => [g.slug, g])) };

// ------------------------------------------------------------------ topics
const grind = JSON.parse(fs.readFileSync("src/data/grind-spots.json", "utf8"));
const grindRelated = new Set(spotRows(grind, null, 0.845).filter((r) => !isDead(r)).flatMap((r) => relatedGuides(r.name, garmoth).map((g) => g.slug)));
const kindOfSource = (s) => (s.site === "garmoth" && grindRelated.has(s.slug) && guideKind(s) === "other" ? "grind" : guideKind(s));
const used = new Set();
const topics = [];
for (const m of MERGES) {
  const sources = m.sources.map((s) => bySite[s.site].get(s.slug)).filter(Boolean);
  sources.forEach((s) => used.add(`${s.site}:${s.slug}`));
  if (sources.length) topics.push({ id: m.id, title: m.title, kind: m.kind ?? kindOfSource(sources[0]), sources });
}
for (const s of [...garmoth, ...foundry]) {
  if (used.has(`${s.site}:${s.slug}`)) continue;
  topics.push({ id: `${s.site}:${s.slug}`, title: s.title, kind: kindOfSource(s), sources: [s] });
}
const rank = { boss: 0, grind: 1, other: 2 };
const newest = (t) => t.sources.map((s) => s.modified).sort().at(-1) ?? "";
topics.sort((a, b) => rank[a.kind] - rank[b.kind] || b.sources.length - a.sources.length || newest(b).localeCompare(newest(a)));
const pick = topics.filter((t) => !args.only || args.only.split(",").includes(t.id));
console.log(`${garmoth.length} Garmoth + ${foundry.length} Foundry guides → ${topics.length} topics (${topics.filter((t) => t.sources.length > 1).length} merged)`);
if (args.list) { for (const t of pick) console.log(`${t.kind.padEnd(5)} ${t.id}  [${t.sources.map((s) => `${s.site[0]}:${s.slug}`).join(", ")}]`); process.exit(0); }

// ------------------------------------------------------------------ caches (+ migration of the v1 file, keyed by Garmoth slug)
fs.mkdirSync(".cache", { recursive: true });
const parts = fs.existsSync(PARTS) ? JSON.parse(fs.readFileSync(PARTS, "utf8")) : {};
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
if (prev.briefs) for (const [slug, b] of Object.entries(prev.briefs)) parts[`garmoth:${slug}|${b.modified}|${b.model}`] ??= { brief: b.brief, title: b.title, chunks: 1 };
const out = { index: [], source: "Garmoth guides (garmoth.com/guides) + Black Desert Foundry (blackdesertfoundry.com), condensed locally with Ollama", version: 2, takenAt: "", model: MODEL, topics: prev.version === 2 ? prev.topics ?? {} : {} };
// index of every topic (so the app lists guides even before their sheet is condensed)
out.index = topics.map((t) => ({ id: t.id, title: t.title, kind: t.kind, sources: t.sources.map((s) => ({ site: s.site, slug: s.slug, title: s.title, url: s.url, modified: s.modified, category: s.category })) }));
const save = () => {
  out.takenAt = new Date().toISOString();
  fs.writeFileSync(OUT, JSON.stringify(out));
  fs.writeFileSync(PARTS, JSON.stringify(parts));
};

// ------------------------------------------------------------------ Ollama
async function ollama(prompt) {
  const r = await fetch("http://127.0.0.1:11434/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, stream: false, think: false, format: SCHEMA, messages: [{ role: "user", content: prompt }], options: { temperature: 0.15, num_ctx: 16384 } }),
  });
  if (!r.ok) throw new Error(`Ollama HTTP ${r.status}: ${await r.text()}`);
  return clean(JSON.parse((await r.json()).message.content));
}
const MERGE_PROMPT = `You merge several partial cheat sheets about the SAME Black Desert Online content into one cheat sheet.
They come from different guides (sources listed with their last-update date) or different parts of one long guide.
Rules:
- Use ONLY facts present in the partial sheets. Never invent anything.
- Combine duplicates: the same boss, phase, zone or topic may appear under slightly different names; output it once,
  with the union of its distinct mechanics (max 6 lines, imperative, max 18 words each) and its single most important danger.
- When sources disagree on a number, keep the value from the most recently updated source.
- Keep every distinct encounter / zone / topic; order them as a player meets them.
- summary: one sentence, max 30 words. requirements max 8, access max 6, tips max 6, rewards max 8.
- difficulty: the hardest stated, or "Unknown".

TOPIC: {title}
SOURCES: {sources}

PARTIAL SHEETS (JSON):
{json}
`;

function sourceText(s) {
  if (s.site === "garmoth") {
    const g = trpc("guide.getGuide", { slug: s.slug });
    return { title: g.title ?? s.title, html: g.text ?? "" };
  }
  const p = getJson(`${WP}/posts?slug=${encodeURIComponent(s.slug)}&_fields=title,content,modified`)[0];
  return { title: decode(p?.title?.rendered) || s.title, html: p?.content?.rendered ?? "" };
}

async function condenseSource(s, kind) {
  const key = `${s.site}:${s.slug}|${s.modified}|${MODEL}`;
  if (parts[key] && !args.force) return parts[key];
  const { title, html } = sourceText(s);
  const text = guideText(html);
  if (text.trim().length < 200) return (parts[key] = { brief: null, title, chunks: 0 });
  const cs = chunks(text);
  const briefs = [];
  for (let i = 0; i < cs.length; i++) briefs.push(await ollama(promptFor(kind).replace("{title}", title + (cs.length > 1 ? ` (part ${i + 1}/${cs.length})` : "")).replace("{text}", cs[i])));
  parts[key] = { brief: cs.length > 1 ? merge(briefs) : briefs[0], partials: cs.length > 1 ? briefs : undefined, title, chunks: cs.length };
  save();
  return parts[key];
}

async function mergeAll(title, inputs) {
  const json = JSON.stringify(inputs.map((x) => ({ source: x.label, ...x.brief })));
  try {
    return await ollama(MERGE_PROMPT.replace("{title}", title).replace("{sources}", inputs.map((x) => x.label).join("; ")).replace("{json}", json.slice(0, 60000)));
  } catch (e) {
    console.log(`   merge pass failed (${e.message}); using rule merge`);
    return merge(inputs.map((x) => x.brief));
  }
}

// ------------------------------------------------------------------ run
let n = 0;
for (const t of pick) {
  n++;
  const sig = t.sources.map((s) => `${s.site}:${s.slug}@${s.modified}`).join(",") + `|${MODEL}`;
  if (out.topics[t.id]?.sig === sig && !args.force) { console.log(`[${n}/${pick.length}] skip ${t.id}`); continue; }
  const t0 = Date.now();
  try {
    const got = [];
    for (const s of t.sources) {
      const p = await condenseSource(s, t.kind);
      if (!p.brief) continue;
      const label = `${s.site === "garmoth" ? "Garmoth" : "BD Foundry"}: ${p.title} (updated ${s.modified.slice(0, 10)})`;
      if (p.partials) got.push(...p.partials.map((b, i) => ({ label: `${label} part ${i + 1}`, brief: b })));
      else got.push({ label, brief: p.brief });
    }
    if (!got.length) { console.log(`[${n}/${pick.length}] skip ${t.id}: no text`); continue; }
    const brief = got.length === 1 ? got[0].brief : await mergeAll(t.title, got);
    out.topics[t.id] = {
      title: t.title, kind: t.kind, model: MODEL, at: new Date().toISOString(), sig,
      sources: t.sources.map((s) => ({ site: s.site, slug: s.slug, title: s.title, url: s.url, modified: s.modified, category: s.category })),
      brief,
    };
    save();
    console.log(`[${n}/${pick.length}] ${t.kind} ${t.id}: ${t.sources.length} source(s), ${got.length} part(s), ${brief.encounters.length} sections, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  } catch (e) {
    console.log(`[${n}/${pick.length}] FAILED ${t.id}: ${e.message}`);
  }
}
save();
console.log(`done: ${Object.keys(out.topics).length} topics in ${OUT}`);