import { describe, expect, it } from "vitest";
import { chunks, clean, guideKind, guideText, heuristicBrief, isBossGuide, merge, pickModel, type Brief } from "./condense";
import { relatedGuides } from "@/features/grind/logic";

const b = (p: Partial<Brief>): Brief => ({ summary: "", difficulty: "Unknown", requirements: [], access: [], encounters: [], tips: [], rewards: [], ...p });

describe("guideText", () => {
  it("turns headings, lists and tables into text", () => {
    const t = guideText("<h2>Phase 1</h2><p>Dodge the &amp; beam</p><ul><li>Guard</li></ul><table><tr><td>AP</td><td>300</td></tr></table><img src=x>");
    expect(t).toContain("## Phase 1");
    expect(t).toContain("Dodge the & beam");
    expect(t).toContain("- Guard");
    expect(t).toContain("AP | 300");
    expect(t).not.toContain("<");
  });
  it("drops page-builder shortcodes", () => expect(guideText("[vc_row][vc_column][vc_column_text]<p>Hello there</p>[/vc_column_text]")).toBe("Hello there"));
});

describe("chunks", () => {
  it("splits at headings within the size", () => {
    const text = "## A\n" + "x".repeat(60) + "\n## B\n" + "y".repeat(60) + "\n## C\nz";
    const parts = chunks(text, 80);
    expect(parts.length).toBe(2); // B + C fit together
    expect(parts.every((p) => p.length <= 80)).toBe(true);
    expect(parts.join("")).toBe(text);
  });
  it("hard-splits a long section", () => expect(chunks("## A\n" + "x".repeat(250), 100).length).toBe(3));
});

describe("merge & clean", () => {
  it("keeps the hardest difficulty, dedupes lists and encounters", () => {
    const m = merge([
      b({ summary: "S", difficulty: "Medium", requirements: ["300 AP"], encounters: [{ name: "Boss", mechanics: ["a"], danger: "" }] }),
      b({ difficulty: "Hard", requirements: ["300 AP", "380 DP"], encounters: [{ name: "boss", mechanics: ["b"], danger: "" }, { name: "Two", mechanics: ["c"], danger: "x" }] }),
    ]);
    expect(m.summary).toBe("S");
    expect(m.difficulty).toBe("Hard");
    expect(m.requirements).toEqual(["300 AP", "380 DP"]);
    expect(m.encounters.map((e) => e.name)).toEqual(["Boss", "Two"]);
  });
  it("clean drops empty encounters and bad difficulty", () => {
    const c = clean({ summary: " s ", difficulty: "Insane", encounters: [{ name: "A", mechanics: [] }, { name: "B", mechanics: ["m", ""] }], tips: ["t"] });
    expect(c.difficulty).toBe("Unknown");
    expect(c.encounters).toEqual([{ name: "B", mechanics: ["m"], danger: "" }]);
    expect(c.summary).toBe("s");
  });
});

describe("heuristic brief", () => {
  it("finds requirements and mechanic sentences per heading", () => {
    const text = "Intro line that explains the content here.\nYou need 300 AP and 380 DP to enter.\n## Phase One\nThe boss will charge forward, dodge to the side quickly.\nNice scenery all around the arena here.\n## Rewards\nDrops a shiny box of goodies for you.";
    const h = heuristicBrief("T", text);
    expect(h.requirements[0]).toContain("300 AP");
    expect(h.encounters[0].name).toBe("Phase One");
    expect(h.encounters[0].mechanics[0]).toMatch(/dodge/);
    expect(h.rewards[0]).toMatch(/shiny box/);
  });
});

describe("guide filter & model pick", () => {
  it("boss guides only", () => {
    expect(isBossGuide({ category: "Content", title: "Black Shrine", desc: "" })).toBe(true);
    expect(isBossGuide({ category: "Gear Upgrade", title: "Boss gear", desc: "" })).toBe(false);
    expect(isBossGuide({ category: "Content", title: "Boss outfit", desc: "" })).toBe(false);
    expect(isBossGuide({ category: "Content", title: "Fishing", desc: "" })).toBe(false);
  });
  it("prefers the chosen model, else the smallest chat model", () => {
    const m = [{ name: "big", size: 30 }, { name: "small", size: 5 }, { name: "nomic-embed-text", size: 1 }];
    expect(pickModel(m, "big")).toBe("big");
    expect(pickModel(m, "")).toBe("small");
    expect(pickModel([], "")).toBeNull();
  });
});

describe("grind-zone guides", () => {
  it("classifies boss / grind / other", () => {
    expect(guideKind({ category: "Content", title: "All New Dark Rifts", desc: "", slug: "dark-rifts" })).toBe("boss");
    expect(guideKind({ category: "Content", title: "Dark Energy Floodlands", desc: "", slug: "dark-energy-floodlands" })).toBe("grind");
    expect(guideKind({ category: "Content", title: "Sniper Rifle Hunting", desc: "", slug: "sniper-rifle-hunting" })).toBe("other");
    expect(guideKind({ category: "Content", title: "Calpheon Ball 2026", desc: "", slug: "calpheon-ball-2026" })).toBe("other");
  });
  it("links spots to their zone guides without false hits", () => {
    const gs = [{ slug: "new-dehkia-party-zones", title: "New Dehkia Party Zones", category: "Content" }, { slug: "krogdalos-sanctuary", title: "Krogdalo's Sanctuary", category: "Content" },
      { slug: "dehkias-lantern", title: "Dehkia's Lantern", category: "Content" }, { slug: "stars-end-remake", title: "Star's End Remake", category: "Content" }];
    expect(relatedGuides("[Dehkia] Tunkuta", gs).map((g) => g.slug)).toEqual(["new-dehkia-party-zones"]);
    expect(relatedGuides("Hexe Sanctuary", gs)).toEqual([]);
    expect(relatedGuides("Star's End", gs).map((g) => g.slug)).toEqual(["stars-end-remake"]);
  });
});
