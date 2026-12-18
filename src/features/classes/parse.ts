/**
 * BDO Class Hub (bdoclasshub.com) parser: the site is static server-rendered HTML; every guide page holds
 * `section.combo-guide` blocks (rotations, mobility, specifics, add-ons, video, change log). Port of
 * bdocomp/classhub.py — parsed with the browser's DOMParser and rendered as React (never raw HTML).
 */
export const BASE = "https://bdoclasshub.com/";
export const classUrl = (slug: string) => `${BASE}classes/${slug}/index.html`;
export const pvpUrl = (specUrl: string) => new URL("pvp/index.html", specUrl).href;

export interface Spec { key: string; name: string; url: string }
export interface Skill { name: string; icon: string; fx: string[] }
export interface Step { keys: string; skills: Skill[]; extra: string; tags: string[] }
export type Rich = { t: string; b?: boolean }[]; // text runs, b = skill name / bold
export type Block =
  | { type: "chain"; title: string; steps: Step[]; note: Rich }
  | { type: "notes"; title: string; items: Rich[] }
  | { type: "addons"; items: { name: string; desc: string; icon: string; effects: [string, string][] }[] }
  | { type: "video"; url: string; thumb: string }
  | { type: "changelog"; entries: { date: string; source: string; items: { tag: string; text: Rich; scope: string }[] }[] }
  | { type: "soon"; text: string }
  | { type: "text"; rich: Rich };
export interface Section { id: string; kicker: string; title: string; blocks: Block[] }
export interface Guide { url: string; title: string; stats: [string, string][]; experts: { name: string; spec: string; why: string }[]; sections: Section[] }

const ws = (s: string) => s.replace(/\s+/g, " ").replace(/\s+([,.:;)])/g, "$1").replace(/\( /g, "(").trim();
const text = (n: Element | null | undefined) => (n ? ws(textOf(n)) : "");
function textOf(n: Node): string {
  let out = "";
  n.childNodes.forEach((c) => {
    if (c.nodeType === 3) out += c.textContent ?? "";
    else if (c.nodeType === 1) {
      const tag = (c as Element).tagName.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "svg") return;
      if (["br", "p", "li", "div"].includes(tag) && out) out += " ";
      out += textOf(c);
    }
  });
  return out;
}
const has = (e: Element, cls: string) => e.classList.contains(cls);
const child = (e: Element, tag: string | null, cls?: string) =>
  [...e.children].find((c) => (!tag || c.tagName.toLowerCase() === tag) && (!cls || has(c, cls))) ?? null;
const find = (e: Element, sel: string) => e.querySelector(sel);
const all = (e: Element, sel: string) => [...e.querySelectorAll(sel)];
const abs = (base: string, src: string | null) => (src ? new URL(src, base).href : "");

/** Text runs with inline skill names / <strong> in bold. */
export function rich(n: Element): Rich {
  const out: Rich = [];
  const walk = (x: Node) => {
    x.childNodes.forEach((c) => {
      if (c.nodeType === 3) out.push({ t: c.textContent ?? "" });
      else if (c.nodeType === 1) {
        const el = c as Element, tag = el.tagName.toLowerCase();
        if (tag === "script" || tag === "style" || tag === "svg") return;
        if (has(el, "skill-inline") || tag === "strong" || tag === "b") out.push({ t: text(el), b: true });
        else if (has(el, "changelog-scope")) return; // shown separately
        else { if (tag === "br") out.push({ t: " " }); walk(el); }
      }
    });
  };
  walk(n);
  // normalise whitespace across runs
  const merged: Rich = [];
  for (const r of out) {
    const t = r.t.replace(/\s+/g, " ");
    if (!t) continue;
    const last = merged[merged.length - 1];
    if (last && !!last.b === !!r.b) last.t += t; else merged.push({ t, b: r.b });
  }
  if (merged.length) { merged[0].t = merged[0].t.trimStart(); merged[merged.length - 1].t = merged[merged.length - 1].t.trimEnd(); }
  return merged.filter((r) => r.t);
}
export const richText = (r: Rich) => r.map((x) => x.t).join("");

function chain(n: Element, base: string): Block {
  const title = child(n, "h3");
  const steps: Step[] = all(n, "li.combo-step").map((li) => {
    const keys = find(li, "kbd");
    const skills: Skill[] = [];
    const box = find(li, "div.combo-skills");
    if (box) for (const sp of box.children) {
      if (has(sp, "combo-skill")) {
        const img = sp.querySelector("img");
        skills.push({ name: text(find(sp, "span.combo-skill-name") ?? sp), icon: abs(base, img?.getAttribute("src") ?? null), fx: [] });
      } else if (has(sp, "skill-fx") && skills.length) skills[skills.length - 1].fx.push(...all(sp, "span.fx-chip").map(text));
    }
    const extra = find(li, "span.combo-step-extra");
    return { keys: text(keys), skills, extra: extra ? text(extra) : "", tags: all(li, "span.specifics-tag").map(text) };
  });
  const note = child(n, "p", "combo-chain-note");
  return { type: "chain", title: text(title), steps, note: note ? rich(note) : [] };
}

function section(sec: Element, base: string): Section {
  const inner = child(sec, "div", "combo-guide-inner") ?? sec;
  const kicker = child(inner, "p", "combo-kicker");
  const title = child(inner, "h2");
  const out: Section = { id: sec.id, kicker: text(kicker), title: text(title), blocks: [] };
  for (const el of inner.children) {
    if (el === kicker || el === title) continue;
    const tag = el.tagName.toLowerCase();
    if (has(el, "combo-chain")) out.blocks.push(chain(el, base));
    else if (has(el, "combo-notes")) out.blocks.push({ type: "notes", title: text(child(el, "h3")) || "Notes", items: all(el, "li").map(rich) });
    else if (has(el, "addon-list")) {
      out.blocks.push({
        type: "addons",
        items: all(el, "article.addon-card").map((card) => ({
          name: text(find(card, ".addon-card-name")), desc: text(find(card, ".addon-card-desc")),
          icon: abs(base, find(card, "img.addon-card-icon")?.getAttribute("src") ?? null),
          effects: all(card, "li.addon-effect").map((e) => [text(find(e, ".addon-effect-label")), text(find(e, ".addon-effect-value"))] as [string, string]),
        })),
      });
    } else if (has(el, "guide-video")) {
      const a = el.querySelector("a"), fr = el.querySelector("iframe"), poster = el.querySelector("img");
      const id = el.getAttribute("data-youtube-id");
      const url = a?.getAttribute("href") || fr?.getAttribute("src") || (id ? `https://www.youtube.com/watch?v=${id}` : "");
      if (url) out.blocks.push({ type: "video", url, thumb: abs(base, poster?.getAttribute("src") ?? null) });
    } else if (has(el, "changelog-list")) {
      out.blocks.push({
        type: "changelog",
        entries: all(el, "details.changelog-entry").map((det) => ({
          date: text(find(det, ".changelog-date")) || det.getAttribute("data-date") || "",
          source: find(det, "a.changelog-source")?.getAttribute("href") ?? "",
          items: all(det, "li.changelog-item").map((li) => {
            const desc = find(li, ".changelog-desc") ?? find(li, ".changelog-item-body") ?? li;
            return { tag: text(find(li, ".changelog-tag")), text: rich(desc), scope: text(find(li, ".changelog-scope")) };
          }),
        })),
      });
    } else if (has(el, "pvp-guide-soon")) out.blocks.push({ type: "soon", text: text(el) || "Coming soon" });
    else if (["p", "ul", "ol", "div"].includes(tag) && !has(el, "controls-toggle-mount") && text(el)) out.blocks.push({ type: "text", rich: rich(el) });
  }
  return out;
}

export function parseGuide(html: string, url: string): Guide {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const root = doc.documentElement;
  const stats = all(root, "div.path-hero-stat").map((s) => [text(find(s, ".path-hero-stat-label")), text(find(s, ".path-hero-stat-value"))] as [string, string]).filter(([a, b]) => a && b);
  const experts = all(root, ".expert-card-body").map((c) => ({ name: text(find(c, ".expert-name")), spec: text(find(c, ".expert-spec-pill")), why: text(find(c, ".expert-why")) })).filter((e) => e.name);
  return { url, title: text(find(root, "h2.classes_title")), stats, experts, sections: all(root, "section.combo-guide").map((s) => section(s, url)) };
}

/** Specs listed on a class index page; single-spec classes get one "main" entry pointing at the index itself. */
export function parseSpecs(html: string, slug: string): Spec[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: Spec[] = [];
  for (const a of doc.querySelectorAll("a")) {
    const href = a.getAttribute("href") ?? "";
    const m = href.match(/^([a-z-]+)\/index\.html$/);
    if (m && m[1] !== "pvp" && !out.some((o) => o.key === m[1])) out.push({ key: m[1], name: m[1].replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()), url: new URL(href, classUrl(slug)).href });
  }
  return out.length ? out : [{ key: "main", name: "Guide", url: classUrl(slug) }];
}

export const SPEC_TO_GARMOTH: Record<string, "awak" | "succ" | "asc"> = { awakening: "awak", succession: "succ", ascension: "asc" };
