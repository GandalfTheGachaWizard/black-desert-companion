import { describe, expect, it } from "vitest";
import { MERGES } from "./topics";
import { buildEntries, TOPIC_BY_SOURCE } from "./data";
import type { GuideMeta } from "./condense";

describe("topic merges", () => {
  it("every source belongs to at most one merged topic, ids are unique", () => {
    const seen = new Set<string>();
    for (const t of MERGES) for (const s of t.sources) {
      const k = `${s.site}:${s.slug}`;
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
    }
    expect(new Set(MERGES.map((t) => t.id)).size).toBe(MERGES.length);
  });
  it("the group Black Shrine and Edania bosses are covered", () => {
    const ids = MERGES.map((t) => t.id);
    expect(ids).toContain("black-shrine-party");
    expect(ids).toContain("edania-bosses");
  });
});

describe("entries", () => {
  const g = (slug: string): GuideMeta => ({ slug, title: slug, desc: "", description: "", category: "Content", modified: "2026-01-01T00:00:00.000Z", img: null, url: "" });
  it("live Garmoth guides already in a bundled topic are not listed twice", () => {
    const covered = [...TOPIC_BY_SOURCE.keys()].find((k) => k.startsWith("garmoth:"));
    const extra = g("some-brand-new-guide");
    const live = covered ? [g(covered.slice(8)), extra] : [extra];
    const entries = buildEntries(live);
    expect(entries.filter((e) => e.sources.some((s) => `${s.site}:${s.slug}` === covered)).length).toBe(covered ? 1 : 0);
    expect(entries.find((e) => e.id === "garmoth:some-brand-new-guide")?.topic).toBeNull();
  });
});
