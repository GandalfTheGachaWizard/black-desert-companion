/**
 * World-boss schedule math, ported from Garmoth's boss timer (entry bundle `I_`): every table row is a weekday + "HH:MM"
 * in the region's table time; UTC = table time + `offsets[region]` hours (a fixed shift; Garmoth ships new offsets when a
 * region changes its clock, so we never apply DST to the table ourselves). Display is in the user's local zone.
 */

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export interface Row { bosses: string[]; time: string }
export interface Schedule {
  source: string;
  takenAt?: string;
  tables: Record<string, Partial<Record<Day, Row[]>>>;
  offsets: Record<string, number>;
}
export interface Spawn { key: string; when: number; bosses: string[] }

const H = 3600_000, DAY = 24 * H, WEEK = 7 * DAY;

/** Monday 00:00 UTC of the UTC week containing `ms`. */
export function utcMonday(ms: number): number {
  const d = new Date(ms);
  const dow = (d.getUTCDay() + 6) % 7; // Mon=0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - dow * DAY;
}

/** All spawns with from <= when < to, sorted. */
export function spawnsBetween(s: Schedule, region: string, from: number, to: number): Spawn[] {
  const table = s.tables[region] ?? {};
  const off = s.offsets[region] ?? 0;
  const out: Spawn[] = [];
  for (let w = utcMonday(from) - WEEK; w < to + WEEK; w += WEEK) {
    DAYS.forEach((day, di) => {
      for (const r of table[day] ?? []) {
        const [hh, mm] = r.time.split(":").map(Number);
        const when = w + di * DAY + (hh + off) * H + mm * 60_000;
        if (when >= from && when < to) out.push({ key: `${region}:${when}`, when, bosses: [...r.bosses] });
      }
    });
  }
  return out.sort((a, b) => a.when - b.when);
}

/** Next `n` spawns; a spawn stays listed for `graceMs` after it happens (Garmoth keeps it 15 min). */
export function upcoming(s: Schedule, region: string, now: number, n: number, graceMs = 0): Spawn[] {
  return spawnsBetween(s, region, now - graceMs, now + 15 * DAY).slice(0, n);
}

// ---------------------------------------------------------------- local-time placement (DST-safe, any zone)

export interface Zoned { y: number; m: number; d: number; day: number /* Mon=0 */; minute: number }
const fmtCache = new Map<string, Intl.DateTimeFormat>();
export function zoned(ms: number, tz?: string): Zoned {
  const key = tz ?? "";
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23", weekday: "short" });
    fmtCache.set(key, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  return { y: +p.year, m: +p.month, d: +p.day, day, minute: +p.hour * 60 + +p.minute };
}
/** Calendar key ("2026-12-14") of the local Monday of the week containing `ms`. */
export function weekKey(ms: number, tz?: string): string {
  const z = zoned(ms, tz);
  const mon = new Date(Date.UTC(z.y, z.m - 1, z.d) - z.day * DAY);
  return mon.toISOString().slice(0, 10);
}
/** Where an instant lands on the local Mon–Sun grid of the week containing `now` (null = another week). */
export function gridSlot(ms: number, now: number, tz?: string): { day: number; minute: number } | null {
  if (weekKey(ms, tz) !== weekKey(now, tz)) return null;
  const z = zoned(ms, tz);
  return { day: z.day, minute: z.minute };
}

// ---------------------------------------------------------------- guild wars (user-defined, local time)

export type WarKind = "Node War" | "Conquest War";
export interface WarDef { id: string; kind: WarKind; label: string; days: number[] /* Mon=0 */; start: string; durationMin: number; enabled: boolean }
export interface WarEvent { key: string; kind: WarKind; label: string; when: number; endsAt: number }

export const DEFAULT_WARS: WarDef[] = [
  { id: "nw", kind: "Node War", label: "Node War", days: [0, 1, 2, 3, 4, 6], start: "20:00", durationMin: 60, enabled: true },
  { id: "cq", kind: "Conquest War", label: "Conquest War", days: [5], start: "20:00", durationMin: 60, enabled: true },
];

/** War occurrences overlapping [from, to), in the process's local zone. */
export function warsBetween(defs: WarDef[], from: number, to: number): WarEvent[] {
  const out: WarEvent[] = [];
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 1);
  for (const d = new Date(start); d.getTime() < to; d.setDate(d.getDate() + 1)) {
    const dow = (d.getDay() + 6) % 7;
    for (const w of defs) {
      if (!w.enabled || !w.days.includes(dow)) continue;
      const [hh, mm] = w.start.split(":").map(Number);
      const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm).getTime();
      const end = at + w.durationMin * 60_000;
      if (end > from && at < to) out.push({ key: `war:${w.id}:${at}`, kind: w.kind, label: w.label, when: at, endsAt: end });
    }
  }
  return out.sort((a, b) => a.when - b.when);
}
/** The war in progress, else the next one (within 8 days). */
export function nextWar(defs: WarDef[], now: number): WarEvent | null {
  return warsBetween(defs, now, now + 8 * DAY)[0] ?? null;
}

// ---------------------------------------------------------------- Discord text

/** Discord renders <t:EPOCH:t>/<t:EPOCH:R> in each reader's own zone. */
export const discordTime = (ms: number) => `<t:${Math.floor(ms / 1000)}:t> (<t:${Math.floor(ms / 1000)}:R>)`;
export function discordSpawn(names: string[], when: number, region: string): string {
  return `:crossed_swords: **${names.join(" & ")}** (${region.toUpperCase()}) spawns ${discordTime(when)}`;
}
export function discordWar(w: WarEvent): string {
  return `:shield: **${w.label}** starts ${discordTime(w.when)}, ends <t:${Math.floor(w.endsAt / 1000)}:t>`;
}

/** Parse Garmoth's boss-timer entry bundle: the schedule table and the region offsets. */
export function scheduleFromBundle(js: string, parse: (src: string) => unknown, balanced: (t: string, i: number) => string): Omit<Schedule, "source"> | null {
  const i = js.indexOf("{eu:{mon:[");
  const mo = js.match(/\{eu:-?\d+,[^{}]*console_eu:-?\d+[^{}]*\}/);
  if (i < 0 || !mo) return null;
  const tables = parse(balanced(js, i)) as Schedule["tables"];
  const offsets = parse(mo[0]) as Record<string, number>;
  if (!tables?.eu || typeof offsets?.eu !== "number") return null;
  return { tables, offsets, takenAt: new Date().toISOString() };
}
