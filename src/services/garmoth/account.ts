import { create } from "zustand";
import { sendGarmoth } from "@/services/http";
import { log } from "@/services/diagnostics";
import { API } from "./core";

/**
 * The user's Garmoth login, so the app can save crystal and consumable presets to their account (owner's decision,
 * 2026-12-19). The token is the value of garmoth.com's `garmoth_token` cookie, pasted once in Settings.
 *
 * Kept out of everything that leaves the machine: the localStorage key has no "bdc:" prefix, so Export, Import,
 * Reset and bug reports never see it, and it is never logged. Requests go through the desktop backend (sendGarmoth).
 */
export const TOKEN_KEY = "garmoth-token";

/** The cookie value as users copy it: URL-encoded ("123%7Cabc"), quoted, "Bearer …" or "garmoth_token=…". */
export function normalizeToken(raw: string): string | null {
  let t = raw.trim().replace(/^["']|["']$/g, "").replace(/^garmoth_token=/, "").replace(/^Bearer\s+/i, "").trim();
  try { if (/%[0-9A-Fa-f]{2}/.test(t)) t = decodeURIComponent(t); } catch { /* keep as typed */ }
  return /^[\x21-\x7e]+$/.test(t) ? t : null; // printable, no spaces/line breaks (it becomes an HTTP header)
}

/** A readable error for a failed Garmoth call (never includes the token). */
export function apiError(status: number, body: string): string {
  if (status === 401 || status === 419) return "Your Garmoth login has expired or the token is wrong. Paste a new one in Settings → Garmoth account.";
  let msg = "";
  try { const j = JSON.parse(body); msg = String(j?.error ?? j?.message ?? ""); } catch { /* not JSON */ }
  if (msg) return `Garmoth: ${msg}`;
  if (status === 403) return "Garmoth refused the request (HTTP 403). Its Cloudflare protection sometimes does this; try again in a minute.";
  return `Garmoth answered HTTP ${status}`;
}

export interface GarmothUser { url: string; name: string }
interface AccountState { user: GarmothUser | null; hasToken: boolean; checking: boolean; error: string | null }
export const useGarmothAccount = create<AccountState>()(() => ({ user: null, hasToken: !!readToken(), checking: false, error: null }));

function readToken(): string | null {
  try { return typeof localStorage === "undefined" ? null : localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

/** JSON call to api.garmoth.com as the signed-in user; `path` like "/crystals/builds/save". */
export async function garmothApi(method: "GET" | "POST", path: string, body?: unknown): Promise<any> {
  const token = readToken();
  if (!token) throw new Error("Connect your Garmoth account in Settings first.");
  const r = await sendGarmoth(method, `${API}${path}`, token, body);
  if (r.status < 200 || r.status >= 300) {
    const msg = apiError(r.status, r.body);
    log("warn", "garmoth", `${method} ${path.split("/").slice(0, 3).join("/")}: HTTP ${r.status}`);
    if (r.status === 401 || r.status === 419) useGarmothAccount.setState({ user: null, error: msg });
    throw new Error(msg);
  }
  if (!r.body.trim()) return null; // e.g. /builds/delete answers 200 with an empty body
  try { return JSON.parse(r.body); } catch { throw new Error("Garmoth sent an unexpected answer"); }
}

/** Who the stored token belongs to (GET /user); clears `user` and sets `error` when it doesn't work. */
let checking: Promise<GarmothUser | null> | null = null;
export function checkAccount(): Promise<GarmothUser | null> {
  checking ??= doCheck().finally(() => { checking = null; });
  return checking;
}
async function doCheck(): Promise<GarmothUser | null> {
  if (!readToken()) { useGarmothAccount.setState({ user: null, hasToken: false, error: null }); return null; }
  useGarmothAccount.setState({ checking: true, error: null });
  try {
    const j = await garmothApi("GET", "/user");
    const u = j?.user ?? j;
    if (!u?.url) throw new Error("Garmoth didn't say who this token belongs to.");
    const user = { url: String(u.url), name: String(u.name ?? u.username ?? u.url) };
    useGarmothAccount.setState({ user, hasToken: true, checking: false });
    return user;
  } catch (e) {
    useGarmothAccount.setState({ user: null, checking: false, error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

/** Store a pasted token and check it; a token that doesn't work is not kept. */
export async function connectAccount(raw: string): Promise<GarmothUser | null> {
  const t = normalizeToken(raw);
  if (!t) { useGarmothAccount.setState({ error: "Paste the value of your garmoth_token cookie." }); return null; }
  localStorage.setItem(TOKEN_KEY, t);
  useGarmothAccount.setState({ hasToken: true });
  const u = await checkAccount();
  if (!u) { localStorage.removeItem(TOKEN_KEY); useGarmothAccount.setState({ hasToken: false }); }
  return u;
}

export function disconnectAccount() {
  localStorage.removeItem(TOKEN_KEY);
  useGarmothAccount.setState({ user: null, hasToken: false, error: null });
}

/** The signed-in user, checking the token once per session when needed. */
export async function currentUser(): Promise<GarmothUser | null> {
  return useGarmothAccount.getState().user ?? (readToken() ? checkAccount() : null);
}
