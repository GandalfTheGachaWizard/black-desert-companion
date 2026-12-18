import { describe, expect, it } from "vitest";
import { compareVersions, isNewer, parseVersion } from "./updates";

describe("update check", () => {
  it("compares versions numerically, ignoring a v prefix and pre-release suffixes", () => {
    expect(parseVersion("v0.10.1")).toEqual([0, 10, 1]);
    expect(compareVersions("0.10.0", "0.9.9")).toBe(1);
    expect(compareVersions("v0.2.0", "0.2.0")).toBe(0);
    expect(compareVersions("0.2.0", "0.2.1")).toBe(-1);
    expect(compareVersions("1.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.3.0-beta", "0.2.9")).toBe(1);
  });
  it("only a newer release is announced", () => {
    const rel = (version: string) => ({ version, url: "", name: "", publishedAt: "", notes: "" });
    expect(isNewer(rel("999.0.0"))).toBe(true);
    expect(isNewer(rel("0.0.1"))).toBe(false);
    expect(isNewer(null)).toBe(false);
  });
});
