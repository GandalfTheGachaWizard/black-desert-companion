import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// CI runs on Linux, where `Sailing.tsx` and `sailing.ts` are different files. On Windows they clash, and the
// release build broke (v0.4.0). These checks catch such names on Linux before a release.
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

function clashes(keyOf: (f: string) => string | null) {
  const seen = new Map<string, string>();
  const out: string[] = [];
  for (const f of files) {
    const key = keyOf(f);
    if (key === null) continue;
    const other = seen.get(key);
    if (other && other !== f) out.push(`${other} <-> ${f}`);
    else seen.set(key, f);
  }
  return out;
}

describe("file names work on case-insensitive file systems (Windows)", () => {
  it("no two paths differ only in letter case", () => {
    expect(clashes((f) => f.toLowerCase())).toEqual([]);
  });

  it("no two modules resolve to the same import path (e.g. ./Sailing.tsx and ./sailing.ts)", () => {
    const mod = /\.(m?[jt]sx?)$/;
    expect(clashes((f) => (mod.test(f) && !f.endsWith(".d.ts") ? f.replace(mod, "").toLowerCase() : null))).toEqual([]);
  });
});
