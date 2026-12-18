import { describe, expect, it } from "vitest";
import snap from "@/data/bosses-schedule.json";
import { discordSpawn, gridSlot, nextWar, scheduleFromBundle, spawnsBetween, upcoming, utcMonday, warsBetween, weekKey, zoned, type Schedule, type WarDef } from "./schedule";

const S: Schedule = {
  source: "test",
  tables: { eu: { mon: [{ bosses: ["kzarka"], time: "00:15" }, { bosses: ["nouver"], time: "22:15" }], sun: [{ bosses: ["karanda"], time: "23:30" }] }, na: { mon: [{ bosses: ["kutum"], time: "10:00" }] } },
  offsets: { eu: -1, na: 8 },
};
const U = (s: string) => Date.parse(s);

describe("boss schedule (Garmoth table + fixed region offset)", () => {
  it("Monday 00:00 UTC", () => {
    expect(new Date(utcMonday(U("2026-12-17T15:00:00Z"))).toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(new Date(utcMonday(U("2026-12-14T00:00:00Z"))).toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(new Date(utcMonday(U("2026-12-20T23:59:00Z"))).toISOString()).toBe("2026-12-14T00:00:00.000Z");
  });
  it("EU table time minus one hour is UTC, wrapping into the previous day", () => {
    const sp = spawnsBetween(S, "eu", U("2026-12-13T00:00:00Z"), U("2026-12-15T00:00:00Z"));
    expect(sp.map((s) => new Date(s.when).toISOString())).toEqual([
      "2026-12-13T22:30:00.000Z", // Sun 23:30 table → Sun 22:30 UTC
      "2026-12-13T23:15:00.000Z", // Mon 00:15 table → Sun 23:15 UTC
      "2026-12-14T21:15:00.000Z",
    ]);
  });
  it("same offset in summer (Garmoth ships new offsets instead of applying DST)", () => {
    const sp = spawnsBetween(S, "eu", U("2026-07-13T00:00:00Z"), U("2026-07-14T00:00:00Z"));
    expect(new Date(sp[0].when).toISOString()).toBe("2026-07-13T21:15:00.000Z");
  });
  it("NA: table + 8 h", () => {
    const sp = spawnsBetween(S, "na", U("2026-12-14T00:00:00Z"), U("2026-12-15T00:00:00Z"));
    expect(new Date(sp[0].when).toISOString()).toBe("2026-12-14T18:00:00.000Z");
  });
  it("upcoming: next N in order, grace keeps a just-spawned boss", () => {
    const now = U("2026-12-14T21:20:00Z");
    expect(upcoming(S, "eu", now, 2).map((s) => s.bosses[0])).toEqual(["karanda", "kzarka"]);
    expect(upcoming(S, "eu", now, 1, 15 * 60_000)[0].bosses).toEqual(["nouver"]);
  });
  it("real snapshot: every region resolves and keys are unique", () => {
    const s = snap as unknown as Schedule;
    for (const r of Object.keys(s.tables)) {
      const sp = upcoming(s, r, U("2026-12-17T12:00:00Z"), 30);
      expect(sp.length).toBe(30);
      expect(new Set(sp.map((x) => x.key)).size).toBe(30);
      expect(sp.every((x, i) => !i || x.when >= sp[i - 1].when)).toBe(true);
    }
  });
  it("parses the table and offsets out of a bundle", () => {
    const js = `var a=1,L_={eu:{mon:[{bosses:[\`kzarka\`],time:\`00:15\`}]}},R_={eu:-1,console_eu:2,na:8};`;
    const bal = (t: string, i: number) => { let d = 0; for (let k = i; k < t.length; k++) { if (t[k] === "{") d++; if (t[k] === "}" && --d === 0) return t.slice(i, k + 1); } return ""; };
    const r = scheduleFromBundle(js, (src) => new Function(`return (${src})`)(), bal)!;
    expect(r.tables.eu.mon![0]).toEqual({ bosses: ["kzarka"], time: "00:15" });
    expect(r.offsets.na).toBe(8);
  });
});

describe("local week grid (zone-aware, DST-safe)", () => {
  it("places a UTC instant in Europe/Paris winter (+1) and summer (+2)", () => {
    expect(zoned(U("2026-12-14T21:15:00Z"), "Europe/Paris")).toMatchObject({ day: 0, minute: 22 * 60 + 15 });
    expect(zoned(U("2026-07-13T21:15:00Z"), "Europe/Paris")).toMatchObject({ day: 0, minute: 23 * 60 + 15 });
  });
  it("crosses midnight into the next local day", () => {
    expect(zoned(U("2026-12-13T23:15:00Z"), "Europe/Paris")).toMatchObject({ day: 0, minute: 15 }); // Sun 23:15Z = Mon 00:15 CET
    expect(zoned(U("2026-12-14T03:00:00Z"), "America/New_York")).toMatchObject({ day: 6, minute: 22 * 60 }); // Sun 22:00 EST
  });
  it("only the current local week is on the grid", () => {
    const now = U("2026-12-17T12:00:00Z");
    expect(weekKey(now, "Europe/Paris")).toBe("2026-12-14");
    expect(gridSlot(U("2026-12-13T23:15:00Z"), now, "Europe/Paris")).toEqual({ day: 0, minute: 15 });
    expect(gridSlot(U("2026-12-13T22:15:00Z"), now, "Europe/Paris")).toBeNull(); // Sun 23:15 local = last week
    // DST change week (EU: last Sunday of March)
    expect(weekKey(U("2026-03-29T12:00:00Z"), "Europe/Paris")).toBe("2026-03-23");
    expect(zoned(U("2026-03-29T12:00:00Z"), "Europe/Paris")).toMatchObject({ day: 6, minute: 14 * 60 });
  });
});

describe("guild wars (local time)", () => {
  (globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = "Europe/Paris"; // war times are local
  const wars: WarDef[] = [
    { id: "nw", kind: "Node War", label: "Node War", days: [0, 1, 2, 3, 4, 6], start: "20:00", durationMin: 60, enabled: true },
    { id: "cq", kind: "Conquest War", label: "Conquest War", days: [5], start: "20:00", durationMin: 60, enabled: true },
  ];
  it("next war is tonight at 20:00 local", () => {
    const w = nextWar(wars, U("2026-12-17T15:00:00Z"))!; // Thu 16:00 CET
    expect(w.kind).toBe("Node War");
    expect(new Date(w.when).toISOString()).toBe("2026-12-17T19:00:00.000Z");
    expect(w.endsAt - w.when).toBe(3_600_000);
  });
  it("a war in progress is still 'next' until it ends; Saturday is Conquest", () => {
    expect(nextWar(wars, U("2026-12-17T19:30:00Z"))!.when).toBe(U("2026-12-17T19:00:00Z"));
    expect(nextWar(wars, U("2026-12-18T20:30:00Z"))!.kind).toBe("Conquest War"); // Fri after the war → Sat
  });
  it("summer time keeps 20:00 local", () => {
    expect(new Date(nextWar(wars, U("2026-07-16T12:00:00Z"))!.when).toISOString()).toBe("2026-07-16T18:00:00.000Z");
  });
  it("disabled wars and a week of occurrences", () => {
    expect(warsBetween(wars, U("2026-12-14T00:00:00Z"), U("2026-12-21T00:00:00Z")).length).toBe(7);
    expect(nextWar(wars.map((w) => ({ ...w, enabled: false })), Date.now())).toBeNull();
  });
});

describe("discord text", () => {
  it("uses epoch timestamps", () => {
    expect(discordSpawn(["Kzarka", "Nouver"], 1797_000_000_000, "eu")).toBe(":crossed_swords: **Kzarka & Nouver** (EU) spawns <t:1797000000:t> (<t:1797000000:R>)");
  });
});
