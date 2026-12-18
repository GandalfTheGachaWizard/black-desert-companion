/** Silver / numbers / durations — every view formats through these. */
export function silver(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "–";
  const a = Math.abs(v);
  const units: [number, string][] = [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]];
  for (const [d, s] of units) {
    if (a >= d) {
      const x = v / d;
      return `${x.toFixed(Math.abs(x) < 10 ? digits : Math.abs(x) < 100 ? 1 : 0)}${s}`;
    }
  }
  return Math.round(v).toLocaleString("en-US");
}
export const int = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : Math.round(v).toLocaleString("en-US"));
export const pct = (v: number | null | undefined, digits = 1, sign = true) =>
  v === null || v === undefined || !Number.isFinite(v) ? "–" : `${sign && v > 0 ? "+" : ""}${v.toFixed(digits)}%`;

export function duration(ms: number, withSeconds = true): string {
  if (ms <= 0) return withSeconds ? "00:00:00" : "now";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  if (d > 0) return withSeconds ? `${d}d ${p(h)}:${p(m)}:${p(sec)}` : `${d}d ${h}h`;
  return withSeconds ? `${p(h)}:${p(m)}:${p(sec)}` : h ? `${h}h ${m}m` : `${m}m`;
}
export function shortDuration(ms: number): string {
  if (ms <= 0) return "expired";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d`;
}
export function ago(epochMs: number | null | undefined): string {
  if (!epochMs) return "never";
  const d = (Date.now() - epochMs) / 1000;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}
/** English weekday/time regardless of system locale (the user's PC is Polish). */
export const timeFmt = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const dayTimeFmt = (d: Date) => d.toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
export const dateFmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
