/**
 * Condense Garmoth guides into short cheat sheets (port of bdocomp/condense.py).
 * Preferred: the user's local Ollama model with structured JSON output (facts only from the guide), long guides split
 * at "## " headings and merged. Fallback: a rule-based extractor (requirement numbers, headings as encounters, the most
 * mechanic-heavy sentences under each). Pure functions only — no network here.
 */
export const BRIEF_VERSION = 3;
export const CHUNK = 16000;

export interface Encounter { name: string; mechanics: string[]; danger: string }
export interface Brief { summary: string; difficulty: string; requirements: string[]; access: string[]; encounters: Encounter[]; tips: string[]; rewards: string[] }
export const DIFFICULTIES = ["Unknown", "Easy", "Medium", "Hard", "Very hard"];

export const SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    difficulty: { type: "string", enum: ["Easy", "Medium", "Hard", "Very hard", "Unknown"] },
    requirements: { type: "array", items: { type: "string" } },
    access: { type: "array", items: { type: "string" } },
    encounters: {
      type: "array",
      items: { type: "object", properties: { name: { type: "string" }, mechanics: { type: "array", items: { type: "string" } }, danger: { type: "string" } }, required: ["name", "mechanics"] },
    },
    tips: { type: "array", items: { type: "string" } },
    rewards: { type: "array", items: { type: "string" } },
  },
  required: ["summary", "difficulty", "requirements", "access", "encounters", "tips", "rewards"],
};

export const PROMPT = `You turn Black Desert Online guides into a compact in-game cheat sheet.
Rules:
- Use ONLY facts stated in the guide. Never invent numbers, names or mechanics.
- summary: one sentence, max 25 words, what this content is.
- requirements: gear / level / quest prerequisites with exact numbers (e.g. "300 AP / 380 DP (Normal)").
- access: how to enter / reset times / weekly limits, short.
- encounters: one per boss or phase (keep the guide's names), 2-5 mechanics each, imperative,
  max 16 words each ("Forward Guard the white cone", "Split 2/3 on the purple orbs").
  danger: the one thing that wipes or one-shots you in that encounter, or "" if none stated.
- tips: max 5 general tips. rewards: max 6 notable rewards.
- difficulty: your judgement from the guide's wording, or "Unknown".

GUIDE TITLE: {title}

GUIDE:
{text}
`;

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
export function unescapeHtml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] ?? m;
  });
}

function tableText(tbl: string): string {
  const rows: string[] = [];
  for (const tr of tbl.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => unescapeHtml(m[1].replace(/<[^>]+>/g, "").trim())).filter(Boolean);
    if (cells.length) rows.push(cells.join(" | "));
  }
  return "\n" + rows.slice(0, 40).join("\n") + "\n";
}

/** Guide HTML → plain text with "## " headings and "- " list items. */
export function guideText(raw: string, limit = 120000): string {
  // WordPress page-builder shortcodes ([vc_row], [vc_column_text]…) on BD Foundry pages
  let t = raw.replace(/\[\/?(?:vc|et|fusion|av)_[^\]]*\]/gi, "").replace(/<img[^>]*>/gi, "");
  t = t.replace(/<table[\s\S]*?<\/table>/gi, (m) => tableText(m));
  t = t.replace(/<(h[1-6])[^>]*>/gi, "\n## ");
  t = t.replace(/<\/(p|li|h\d|tr|div)>/gi, "\n");
  t = t.replace(/<li[^>]*>/gi, "- ");
  t = t.replace(/<[^>]+>/g, "");
  t = unescapeHtml(t).replace(/\u00a0/g, " ");
  t = t.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return t.slice(0, limit);
}

/** Split at "## " headings into parts of at most ~size chars (a long section is split hard). */
export function chunks(text: string, size = CHUNK): string[] {
  const parts: string[] = [];
  let cur = "";
  for (let sec of text.split(/(?=^## )/m)) {
    while (sec.length > size) { parts.push(sec.slice(0, size)); sec = sec.slice(size); }
    if (cur.length + sec.length > size && cur) { parts.push(cur); cur = ""; }
    cur += sec;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

export function clean(b: any): Brief {
  const strs = (x: unknown, n: number) => (Array.isArray(x) ? x : []).map((s) => String(s ?? "").trim()).filter(Boolean).slice(0, n);
  const enc: Encounter[] = [];
  for (const e of Array.isArray(b?.encounters) ? b.encounters : []) {
    const mech = strs(e?.mechanics, 6);
    if (e?.name && mech.length) enc.push({ name: String(e.name).trim(), mechanics: mech, danger: String(e.danger ?? "").trim() });
  }
  return {
    summary: String(b?.summary ?? "").trim(), difficulty: DIFFICULTIES.includes(b?.difficulty) ? b.difficulty : "Unknown",
    requirements: strs(b?.requirements, 6), access: strs(b?.access, 5), encounters: enc.slice(0, 16), tips: strs(b?.tips, 5), rewards: strs(b?.rewards, 6),
  };
}

export function merge(briefs: Brief[]): Brief {
  const out: Brief = { summary: "", difficulty: "Unknown", requirements: [], access: [], encounters: [], tips: [], rewards: [] };
  for (const b of briefs) {
    out.summary = out.summary || b.summary;
    if (DIFFICULTIES.indexOf(b.difficulty) > DIFFICULTIES.indexOf(out.difficulty)) out.difficulty = b.difficulty;
    for (const k of ["requirements", "access", "tips", "rewards"] as const) for (const x of b[k]) if (!out[k].includes(x)) out[k].push(x);
    const seen = new Set(out.encounters.map((e) => e.name.toLowerCase()));
    out.encounters.push(...b.encounters.filter((e) => !seen.has(e.name.toLowerCase())));
  }
  out.requirements = out.requirements.slice(0, 8); out.access = out.access.slice(0, 6); out.tips = out.tips.slice(0, 6); out.rewards = out.rewards.slice(0, 8);
  out.encounters = out.encounters.slice(0, 24);
  return out;
}

// ------------------------------------------------------------------ rule-based fallback
const MECH = /\b(dodge|iframe|i-frame|block|guard|forward guard|grab|stun|knock|aoe|circle|cone|phase|one.?shot|wipe|explod|avoid|run|split|stack|debuff|dot|cleanse|shield|orb|beam|charge|jump|attack|kill|break|hp|must|need to|careful|watch out)\b|%/gi;
const REQ = /\b\d{3}\s*(?:AP|DP)\b(?:[^.\n]{0,12}?\b\d{3}\s*(?:AP|DP)\b)?/gi;
const shorten = (s: string, n = 150) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");
const mechCount = (s: string) => (s.match(MECH) ?? []).length;

export function heuristicBrief(_title: string, text: string): Brief {
  const sections: [string, string[]][] = [["Overview", []]];
  for (let line of text.split("\n")) {
    line = line.trim();
    if (line.startsWith("## ")) sections.push([line.slice(3).trim(), []]);
    else if (line) sections[sections.length - 1][1].push(line.replace(/^-\s*/, "").trim());
  }
  const reqs: string[] = [];
  for (const [, lines] of sections) for (const ln of lines) for (const m of ln.matchAll(REQ)) {
    const frag = ln.slice(Math.max(0, m.index! - 30), m.index! + m[0].length + 25).replace(/^[\s,.;]+|[\s,.;]+$/g, "");
    if (!reqs.includes(frag)) reqs.push(frag);
  }
  const encounters: Encounter[] = [], rewards: string[] = [];
  let summary = "";
  for (const [head, lines] of sections) {
    const sents = lines.flatMap((ln) => ln.split(/(?<=[.!])\s+/)).map((s) => s.trim()).filter((s) => s.length > 12 && s.length < 260);
    if (!summary && sents.length) summary = sents[0].slice(0, 200);
    if (/reward|loot|drop/i.test(head)) { rewards.push(...sents.slice(0, 6).map((s) => s.slice(0, 120))); continue; }
    if (/intro|overview|requirement|access|how to/i.test(head) || head === "Overview") continue;
    const best = new Set([...sents].sort((a, b) => mechCount(b) - mechCount(a)).filter((s) => mechCount(s) > 0).slice(0, 4));
    if (best.size) encounters.push({ name: head, mechanics: sents.filter((s) => best.has(s)).map((s) => shorten(s)), danger: "" });
  }
  return { summary, difficulty: "Unknown", requirements: reqs.slice(0, 6), access: [], encounters: encounters.slice(0, 16), tips: [], rewards: rewards.slice(0, 6) };
}

// ------------------------------------------------------------------ guide list
export interface GuideMeta { slug: string; title: string; desc: string; description: string; category: string; modified: string; img: string | null; url: string }
const BOSS_RX = /boss|shrine|atoraxxion|undying|erethea|dark rift|rawr|quint|muraka|orzekea|edania part|magnus|subjugat|gladios/i;
export function isBossGuide(g: Pick<GuideMeta, "category" | "title" | "desc">): boolean {
  if (["Gear Upgrade", "Journals", "Garmoth Related"].includes(g.category)) return false;
  if (/outfit|loot|horse|event|gear|journal|storybook/i.test(g.title ?? "")) return false;
  return BOSS_RX.test(`${g.title} ${g.desc}`);
}

const GRIND_RX = /grind|zone|mob\b|monster|floodlands|star.?s.end|sycraia|altar.of.blood|marni|golden.pig|elvia|dehkia|creatures.of|loot.scroll|gyfin|olun/i;
/** Guides about grind spots / monster zones (shown on Grind Spots and pre-condensed with the grind prompt). */
export function isGrindGuide(g: Pick<GuideMeta, "category" | "title" | "desc"> & { slug?: string }): boolean {
  if (["Gear Upgrade", "Journals", "Garmoth Related", "PvP", "Nodewars"].includes(g.category)) return false;
  if (/outfit|horse|event|mount|furniture|ball\b|festa|pre-registration|lantern|hunting|fishing|level|tag|pocket.watch|device/i.test(`${g.title} ${g.slug ?? ""}`)) return false;
  return GRIND_RX.test(`${g.title} ${g.desc} ${g.slug ?? ""}`) && !isBossGuide(g);
}
export type GuideKind = "boss" | "grind" | "other";
export const guideKind = (g: Pick<GuideMeta, "category" | "title" | "desc"> & { slug?: string }): GuideKind => (isBossGuide(g) ? "boss" : isGrindGuide(g) ? "grind" : "other");

/** Grind-zone guides: same output schema, encounters are zones / monster areas. */
export const PROMPT_GRIND = `You turn Black Desert Online grind-zone guides into a compact cheat sheet for grinding.
Rules:
- Use ONLY facts stated in the guide. Never invent numbers, names, prices or mechanics.
- summary: one sentence, max 25 words, what zone(s) this covers and why grind there.
- requirements: AP / DP / level / quest / item prerequisites with exact numbers (e.g. "310 AP / 400 DP").
- access: how to unlock or enter, scrolls/lanterns needed, party size, time limits, short.
- encounters: one per grind zone or monster area (keep the guide's names), 2-5 lines each, imperative,
  max 16 words each: rotation/pull path, dangerous mobs, what the mobs do, what to bring.
  danger: the one thing that kills you or ruins the rotation there, or "" if none stated.
- tips: max 5 general tips. rewards: max 6 notable drops or rewards.
- difficulty: your judgement from the guide's wording, or "Unknown".

GUIDE TITLE: {title}

GUIDE:
{text}
`;
/** Every other guide (gear progression, journals, events, QoL, PvP, node wars…): same schema, encounters = key topics. */
export const PROMPT_GENERAL = `You turn a Black Desert Online guide into a compact cheat sheet a player can read in one minute.
Rules:
- Use ONLY facts stated in the guide. Never invent numbers, names, prices, rates or steps.
- summary: one sentence, max 25 words, what the guide is about and who it is for.
- requirements: prerequisites with exact numbers (level, AP/DP, items, quests, silver), or [] if none stated.
- access: where/how to start it, NPCs, reset times, limits, durations, short.
- encounters: one entry per main topic, step or section of the guide (keep the guide's names), 2-5 lines each,
  imperative, max 18 words each, keeping the exact numbers from the guide.
  danger: the one costly mistake to avoid for that topic, or "" if none stated.
- tips: max 5 practical tips. rewards: max 6 notable rewards, stats or gains (exact values).
- difficulty: your judgement of effort from the guide's wording, or "Unknown".

GUIDE TITLE: {title}

GUIDE:
{text}
`;
export const promptFor = (kind: GuideKind) => (kind === "grind" ? PROMPT_GRIND : kind === "boss" ? PROMPT : PROMPT_GENERAL);

/** Pick the model: the user's choice when installed, otherwise the smallest (a cheat sheet doesn't need the biggest one). */
export function pickModel(models: { name: string; size: number }[], preferred: string): string | null {
  const chat = models.filter((m) => !/embed/i.test(m.name));
  if (!chat.length) return null;
  if (preferred && chat.some((m) => m.name === preferred)) return preferred;
  return [...chat].sort((a, b) => a.size - b.size)[0].name;
}