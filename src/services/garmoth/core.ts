import { getText, type GetOptions } from "@/services/http";

/** Shared Garmoth access: SSR Nuxt payloads, tRPC procedures, asset URLs. Feature services build on this. */
export const SITE = "https://garmoth.com";
export const API = "https://api.garmoth.com/api";
export const ASSETS = "https://assets.garmoth.com";

export const BOSS_NAMES: Record<string, string> = {
  kzarka: "Kzarka", karanda: "Karanda", kutum: "Kutum", nouver: "Nouver", vell: "Vell", garmoth: "Garmoth", offin: "Offin",
  quint: "Quint", muraka: "Muraka", pigking: "Golden Pig King", uturi: "Uturi", sangoon: "Sangoon", bulgasal: "Bulgasal",
  rawrrawr: "Rawr Rawr", blackshadow: "Black Shadow",
};
export const bossName = (id: string) => BOSS_NAMES[id] ?? id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const bossImage = (id: string) => `${ASSETS}/boss/large/${id}.webp`;
export const garmothItemImage = (id: number | string) => `${ASSETS}/items/${id}.webp`;
export const classIcon = (paId: number) => `${ASSETS}/classes/svg/class_icon_${paId}.svg`;

const WRAP = new Set(["Reactive", "ShallowReactive", "Ref", "ShallowRef", "EmptyRef", "EmptyShallowRef", "Set", "Map", "Date", "NuxtError", "Island"]);

/** Rebuild the object graph of a Nuxt 3 `__NUXT_DATA__` (devalue) array. */
export function reviveNuxt(payload: unknown[]): any {
  const memo = new Map<number, unknown>();
  const r = (i: number): unknown => {
    if (i < 0) return null;
    if (memo.has(i)) return memo.get(i);
    const v = payload[i];
    let out: unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const o: Record<string, unknown> = {};
      memo.set(i, o);
      for (const [k, x] of Object.entries(v)) o[k] = typeof x === "number" ? r(x) : x;
      out = o;
    } else if (Array.isArray(v)) {
      if (v.length && typeof v[0] === "string" && WRAP.has(v[0])) {
        if (v[0] === "EmptyRef" || v[0] === "EmptyShallowRef") {
          try { out = JSON.parse(v[1]); } catch { out = null; }
        } else if (v[0] === "Date") out = v[1];
        else if (v[0] === "Set") out = v.slice(1).map((x) => r(x as number));
        else if (v.length > 1 && typeof v[1] === "number") out = r(v[1]);
        else out = null;
      } else {
        const a: unknown[] = [];
        memo.set(i, a);
        for (const x of v) a.push(typeof x === "number" ? r(x) : x);
        out = a;
      }
    } else out = v;
    memo.set(i, out);
    return out;
  };
  return r(0);
}

export function nuxtState(html: string): any {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Garmoth page has no Nuxt payload (site layout changed?)");
  return reviveNuxt(JSON.parse(m[1]));
}

export async function garmothPage(path: string, opts: GetOptions = {}) {
  const r = await getText(`${SITE}${path}`, { ttl: 12 * 3600, ...opts });
  return { state: nuxtState(r.body), meta: r };
}

/** tRPC GET: https://garmoth.com/api/trpc/<proc>?input=<json> → result.data */
export async function trpc<T = any>(proc: string, input?: unknown, opts: GetOptions = {}): Promise<T> {
  let url = `${SITE}/api/trpc/${proc}`;
  if (input !== undefined) url += `?input=${encodeURIComponent(JSON.stringify(input))}`;
  const r = await getText(url, { ttl: 24 * 3600, ...opts });
  const d = JSON.parse(r.body);
  if (d.error) throw new Error(`Garmoth ${proc}: ${d.error?.data?.code ?? d.error?.message ?? "error"}`);
  return d.result.data as T;
}

/** Find the balanced {...} or [...] that starts at text[start]. */
export function balanced(text: string, start: number): string {
  const open = text[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0, inStr: string | null = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === "`" || c === '"' || c === "'") inStr = c;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return text.slice(start, i + 1);
  }
  throw new Error("unbalanced literal");
}

/** Evaluate a JS object literal taken from a Garmoth bundle (plain data only: strings, numbers, arrays, objects). */
export function jsLiteral<T = any>(src: string): T {
  // eslint-disable-next-line no-new-func
  return new Function(`"use strict"; return (${src});`)() as T;
}
