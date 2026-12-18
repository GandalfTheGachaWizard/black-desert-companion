import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "./platform";
import { log } from "./diagnostics";

/**
 * All network access goes through here. Sites (Garmoth, arsha.io, bdocodex, Class Hub) block browser CORS,
 * so in the desktop app Rust fetches them (with a disk cache); in browser/dev mode the Vite dev-proxy does.
 * Both return the cached copy when the network fails (stale=true) so every view keeps working offline.
 */
export interface HttpResult {
  body: string;
  fetchedAt: number; // epoch seconds
  fromCache: boolean;
  stale: boolean; // network failed, cached copy returned
  error: string | null;
}

export interface GetOptions {
  ttl?: number; // seconds a cached copy is fresh (0 = always refetch)
  force?: boolean;
}

const inflight = new Map<string, Promise<HttpResult>>();

export async function getText(url: string, opts: GetOptions = {}): Promise<HttpResult> {
  const ttl = opts.ttl ?? 0;
  const k = `${url}|${opts.force ? 1 : 0}`;
  const running = inflight.get(k);
  if (running) return running;
  const p = (async (): Promise<HttpResult> => {
    const r = await fetchText(url, ttl, !!opts.force);
    if (r.stale) log("warn", "http", `offline copy used for ${host(url)}${r.error ? `: ${r.error}` : ""}`);
    return r;
  })().catch((e) => {
    // the local AI (Ollama) being off is normal, not an error
    log(url.includes("127.0.0.1:11434") ? "info" : "error", "http", `${host(url)}: ${e instanceof Error ? e.message : String(e)}`);
    throw e;
  }).finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}
const host = (u: string) => { try { const x = new URL(u); return x.host + x.pathname.slice(0, 60); } catch { return u.slice(0, 80); } };

/** One GET through the desktop backend (Rust, disk cache) or, in a browser, the Vite dev proxy. */
async function fetchText(url: string, ttl: number, force: boolean): Promise<HttpResult> {
  if (isTauri()) {
    const r = await invoke<{ body: string; fetched_at: number; from_cache: boolean; stale: boolean; error: string | null }>("http_get", { url, ttl, force });
    return { body: r.body, fetchedAt: r.fetched_at, fromCache: r.from_cache, stale: r.stale, error: r.error };
  }
  const q = new URLSearchParams({ url, ttl: String(ttl), force: force ? "1" : "0" });
  const res = await fetch(`/__fetch?${q}`);
  const j = await res.json();
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  return { body: j.body, fetchedAt: j.fetched_at, fromCache: j.from_cache, stale: j.stale, error: j.error };
}

export async function getJson<T = unknown>(url: string, opts: GetOptions = {}): Promise<T & {}> {
  const r = await getText(url, opts);
  return JSON.parse(r.body);
}

/** Same as getJson but also returns freshness info. */
export async function getJsonMeta<T = unknown>(url: string, opts: GetOptions = {}): Promise<{ data: T; meta: HttpResult }> {
  const r = await getText(url, opts);
  return { data: JSON.parse(r.body) as T, meta: r };
}

/** POST JSON to the local Ollama server (never cached). */
export async function postJson<T = unknown>(url: string, body: unknown): Promise<T> {
  const payload = JSON.stringify(body);
  if (isTauri()) return JSON.parse(await invoke<string>("http_post_json", { url, body: payload }));
  const res = await fetch(`/__fetch?${new URLSearchParams({ url })}`, { method: "POST", body: payload });
  const text = await res.text();
  if (!res.ok) throw new Error(text || `HTTP ${res.status}`);
  return JSON.parse(text);
}

/** <img src> for a remote image (downloaded once with a browser UA and cached on disk). */
export function imgSrc(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("data:") || url.startsWith("/")) return url;
  const enc = encodeURIComponent(url);
  if (isTauri()) {
    // Windows WebView2 maps custom schemes to http://<scheme>.localhost
    return navigator.userAgent.includes("Windows") ? `http://bdoimg.localhost/?url=${enc}` : `bdoimg://localhost/?url=${enc}`;
  }
  return `/__img?url=${enc}`;
}

/** Simple serial rate limiter for polite API use: at most `perSecond` starts per second per key. */
const lastStart = new Map<string, number>();
export async function throttle(key: string, perSecond: number): Promise<void> {
  const gap = 1000 / perSecond;
  const now = Date.now();
  const next = Math.max(now, (lastStart.get(key) ?? 0) + gap);
  lastStart.set(key, next);
  if (next > now) await new Promise((r) => setTimeout(r, next - now));
}

/** Offline cache size (desktop: app cache dir; dev: .cache/http). */
export interface CacheInfo { http_bytes: number; http_files: number; img_bytes: number; img_files: number; path: string }
export async function cacheInfo(): Promise<CacheInfo> {
  if (isTauri()) return invoke<CacheInfo>("cache_info");
  return (await fetch("/__cache")).json();
}
/** Delete cached pages ("http"), images ("img") or both; they are downloaded again when needed. */
export async function clearCache(which: "http" | "img" | "all"): Promise<void> {
  if (isTauri()) await invoke("clear_cache", { which });
  else await fetch(`/__cache?clear=${which}`);
}