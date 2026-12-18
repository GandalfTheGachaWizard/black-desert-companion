import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { classify, increment } from "./release.mjs";

describe("release versioning", () => {
  it("maps commit types to version bumps", () => {
    expect(classify("fix: grind silver/h with loot scroll").bump).toBe("patch");
    expect(classify("fix(market): stale prices").bump).toBe("patch");
    expect(classify("feat: life skills tab").bump).toBe("minor");
    expect(classify("feat!: new data format").bump).toBe("major");
    expect(classify("major: 1.0 launch").bump).toBe("major");
    expect(classify("refactor: x", "BREAKING CHANGE: settings reset").bump).toBe("major");
    expect(classify("docs: README").bump).toBe("none");
    expect(classify("Update README").bump).toBe("none");
  });
  it("bumps 0.X for features, the last digit for fixes and the 0 for a major lifecycle event", () => {
    expect(increment("0.4.1", "patch")).toBe("0.4.2");
    expect(increment("0.4.2", "minor")).toBe("0.5.0");
    expect(increment("0.5.3", "major")).toBe("1.0.0");
    expect(increment("0.5.3", "none")).toBe("0.5.3");
  });
});

describe("changelog", () => {
  it("prepends a release under the header and replaces a re-run of the same version", async () => {
    const { addChangelog } = await import("./release.mjs");
    let t = addChangelog("", "0.3.0", "### Features\n- a", "2027-01-01");
    expect(t.startsWith("# Changelog")).toBe(true);
    expect(t).toContain("## v0.3.0 (2027-01-01)\n\n### Features\n- a");
    t = addChangelog(t, "0.4.0", "### Fixes\n- b", "2027-01-02");
    expect(t.indexOf("## v0.4.0")).toBeLessThan(t.indexOf("## v0.3.0"));
    t = addChangelog(t, "0.4.0", "### Fixes\n- c", "2027-01-03");
    expect(t.match(/## v0\.4\.0/g)?.length).toBe(1);
    expect(t).toContain("- c");
    expect(t).toContain("## v0.3.0");
  });
});
