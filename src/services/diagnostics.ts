import { isTauri } from "./platform";

const APP_VERSION = __APP_VERSION__;

/**
 * Diagnostics: a small persisted log (errors, warnings, failed requests, crashes) plus system info, so a bug report
 * always carries the app version, the OS and what went wrong. Nothing is sent anywhere automatically: "Report a bug"
 * opens a pre-filled GitHub issue the user reviews and submits.
 * Debug hooks on `window.bdc` (devtools console, also used by the e2e tests): version, info(), logs(), entries(),
 * clearLogs(), reportUrl(), log(msg), simulateCrash().
 */
export const REPO = "https://github.com/GandalfTheGachaWizard/black-desert-companion";
export const KOFI = "https://ko-fi.com/brando_da";
export const CHANGELOG_URL = `${REPO}/blob/main/CHANGELOG.md`;
const KEY = "bdc-diagnostics-log";
const MAX = 300;

export type LogLevel = "error" | "warn" | "info";
export interface LogEntry { t: number; level: LogLevel; source: string; msg: string }

const hasStorage = typeof localStorage !== "undefined"; // false in unit tests (node)
let buf: LogEntry[] = [];
try { buf = hasStorage ? JSON.parse(localStorage.getItem(KEY) ?? "[]") : []; } catch { buf = []; }
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const save = () => {
  if (saveTimer || !hasStorage) return;
  saveTimer = setTimeout(() => { saveTimer = null; try { localStorage.setItem(KEY, JSON.stringify(buf)); } catch { /* quota */ } }, 500);
};
const listeners = new Set<() => void>();

/** Strip anything that looks like a local path or user name before it is stored. */
export function scrub(s: string): string {
  return s
    .replace(/[A-Z]:\\Users\\[^\\\s"']+/gi, "C:\\Users\\<user>")
    .replace(/\/home\/[^/\s"']+/g, "/home/<user>")
    .replace(/\/Users\/[^/\s"']+/g, "/Users/<user>")
    // login tokens (Garmoth account): Bearer headers, the garmoth_token cookie and Sanctum-style "<id>|<secret>"
    .replace(/(Bearer\s+)[^\s"']+/gi, "$1<token>")
    .replace(/(garmoth_token=)[^;\s"']+/gi, "$1<token>")
    .replace(/\b\d+(\||%7C)[A-Za-z0-9]{16,}/g, "<token>");
}

export function log(level: LogLevel, source: string, msg: unknown) {
  const text = scrub(msg instanceof Error ? `${msg.name}: ${msg.message}` : typeof msg === "string" ? msg : safeJson(msg)).slice(0, 600);
  const last = buf[buf.length - 1];
  if (last && last.msg === text && last.source === source && Date.now() - last.t < 5000) return; // collapse bursts
  buf.push({ t: Date.now(), level, source, msg: text });
  if (buf.length > MAX) buf = buf.slice(-MAX);
  save();
  listeners.forEach((f) => f());
}
const safeJson = (v: unknown) => { try { return JSON.stringify(v); } catch { return String(v); } };

export const getLogs = (): LogEntry[] => [...buf];
export function clearLogs() { buf = []; if (hasStorage) localStorage.removeItem(KEY); listeners.forEach((f) => f()); }
export function onLogs(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }

/** OS and runtime, read from the WebView's user agent (WebView2 on Windows, WebKitGTK on Linux). */
export function systemInfo(): { version: string; os: string; runtime: string; screen: string; locale: string } {
  const ua = navigator.userAgent;
  let os = "Unknown OS";
  const win = ua.match(/Windows NT ([\d.]+)/);
  if (win) os = win[1] === "10.0" ? "Windows 10/11" : `Windows NT ${win[1]}`;
  else if (/Mac OS X ([\d_]+)/.test(ua)) os = `macOS ${ua.match(/Mac OS X ([\d_]+)/)![1].replace(/_/g, ".")}`;
  else if (/Linux/.test(ua)) os = `Linux${/x86_64/.test(ua) ? " x86_64" : ""}`;
  const runtime = isTauri() ? (win ? "desktop (WebView2)" : "desktop (WebKitGTK)") : "browser";
  return { version: APP_VERSION, os, runtime, screen: `${screen.width}x${screen.height} @${devicePixelRatio}x`, locale: navigator.language };
}

const fmt = (e: LogEntry) => `${new Date(e.t).toISOString()} ${e.level.toUpperCase()} [${e.source}] ${e.msg}`;
export function logText(entries = buf, limit = MAX): string {
  const s = systemInfo();
  return [`Black Desert Companion ${s.version} · ${s.os} · ${s.runtime} · ${s.screen} · ${s.locale}`, ...entries.slice(-limit).map(fmt)].join("\n");
}

/** Pre-filled GitHub issue (bug_report.yml form): version, OS and the latest log lines. URL kept under GitHub's limit. */
export function bugReportUrl(page = location.hash || "#/"): string {
  const s = systemInfo();
  const params = (n: number) => new URLSearchParams({
    template: "bug_report.yml", labels: "bug", title: "[Bug] ",
    version: s.version, os: s.os, page: page.replace(/^#\//, "") || "dashboard",
    logs: logText(buf, n),
  });
  let n = 40, url = `${REPO}/issues/new?${params(n)}`;
  while (url.length > 7500 && n > 0) { n = Math.max(0, n - 10); url = `${REPO}/issues/new?${params(n)}`; }
  return url;
}

let armed = false;
const crashListeners = new Set<() => void>();
export const crashArmed = () => armed;
export function onCrashArm(f: () => void) { crashListeners.add(f); return () => { crashListeners.delete(f); }; }
function simulateCrash() {
  armed = true;
  crashListeners.forEach((f) => f());
  setTimeout(() => { armed = false; }, 0); // one-shot: "Try again" renders normally
}

let installed = false;
/** Capture console errors/warnings, uncaught errors and rejected promises; expose `window.bdc` debug hooks. */
export function installDiagnostics() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const orig = { error: console.error.bind(console), warn: console.warn.bind(console) };
  console.error = (...a: unknown[]) => { log("error", "console", a.map((x) => (x instanceof Error ? `${x.name}: ${x.message}` : typeof x === "string" ? x : safeJson(x))).join(" ")); orig.error(...a); };
  console.warn = (...a: unknown[]) => { log("warn", "console", a.map((x) => (typeof x === "string" ? x : safeJson(x))).join(" ")); orig.warn(...a); };
  addEventListener("error", (e) => log("error", "window", e.error ?? e.message));
  addEventListener("unhandledrejection", (e) => log("error", "promise", e.reason));
  log("info", "app", `started ${systemInfo().version} on ${systemInfo().os} (${systemInfo().runtime})`);
  Object.assign(window as unknown as Record<string, unknown>, {
    bdc: { version: APP_VERSION, info: systemInfo, logs: () => logText(), entries: getLogs, clearLogs, reportUrl: bugReportUrl, log: (msg: string) => log("info", "user", msg), simulateCrash },
  });
}