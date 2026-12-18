#!/usr/bin/env node
// Versioning from commit messages (Conventional Commits), used by .github/workflows/release.yml.
//
//   fix: / perf: / revert:            -> patch   0.4.1 -> 0.4.2   (bug fixes)
//   feat:                             -> minor   0.4.2 -> 0.5.0   (new features)
//   major: / type!: / BREAKING CHANGE -> major   0.5.0 -> 1.0.0   (app lifecycle event)
//   docs: chore: test: ci: refactor: style: build:  -> no release
//
//   node scripts/release.mjs next [--bump=patch|minor|major]   prints JSON {current, bump, next, notes}
//   node scripts/release.mjs set <version>                     writes package.json, Cargo.toml, Cargo.lock
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const RANK = { none: 0, patch: 1, minor: 2, major: 3 };

export function classify(subject, body = "") {
  const m = subject.match(/^(\w+)(\([^)]*\))?(!)?:\s*(.*)$/);
  if (!m) return { bump: "none", type: "other", text: subject };
  const [, type, , bang, text] = m;
  const t = type.toLowerCase();
  let bump = "none";
  if (bang || /BREAKING[ -]CHANGE/.test(body) || t === "major") bump = "major";
  else if (t === "feat") bump = "minor";
  else if (t === "fix" || t === "perf" || t === "revert") bump = "patch";
  return { bump, type: t, text };
}

export function increment(v, bump) {
  const [a, b, c] = v.split(".").map(Number);
  if (bump === "major") return `${a + 1}.0.0`;
  if (bump === "minor") return `${a}.${b + 1}.0`;
  if (bump === "patch") return `${a}.${b}.${c + 1}`;
  return v;
}

function lastTag() {
  try { return git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*"); } catch { return null; }
}

function next(force) {
  const current = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
  const tag = lastTag();
  const range = tag ? `${tag}..HEAD` : "HEAD";
  const raw = git("log", range, "--no-merges", "--format=%H%x1f%s%x1f%b%x1e");
  const commits = raw.split("\x1e").map((s) => s.trim()).filter(Boolean).map((s) => {
    const [sha, subject, body] = s.split("\x1f");
    return { sha: sha.slice(0, 7), subject, ...classify(subject, body) };
  }).filter((c) => !/^chore\(release\)/.test(c.subject));
  let bump = commits.reduce((b, c) => (RANK[c.bump] > RANK[b] ? c.bump : b), "none");
  if (force && force !== "auto") bump = force;
  const sections = [["major", "Breaking / major"], ["feat", "Features"], ["fix", "Fixes"], ["perf", "Performance"]];
  const notes = sections.map(([k, title]) => {
    const items = commits.filter((c) => (k === "major" ? c.bump === "major" : c.type === k && c.bump !== "major"));
    return items.length ? `### ${title}\n${items.map((c) => `- ${c.text} (${c.sha})`).join("\n")}` : "";
  }).filter(Boolean).join("\n\n");
  return { current, tag, bump, next: increment(current, bump), commits: commits.length, notes: notes || "Maintenance release." };
}

function set(v) {
  if (!/^\d+\.\d+\.\d+$/.test(v)) throw new Error(`bad version ${v}`);
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  pkg.version = v;
  fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
  const cargo = "src-tauri/Cargo.toml";
  fs.writeFileSync(cargo, fs.readFileSync(cargo, "utf8").replace(/^version = "[^"]+"/m, `version = "${v}"`));
  const lock = "src-tauri/Cargo.lock";
  fs.writeFileSync(lock, fs.readFileSync(lock, "utf8").replace(/(name = "black-desert-companion"\nversion = )"[^"]+"/, `$1"${v}"`));
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === "next") {
  const force = (process.argv.find((a) => a.startsWith("--bump=")) ?? "").slice(7) || undefined;
  console.log(JSON.stringify(next(force), null, 2));
} else if (cmd === "set") {
  set(arg);
  console.log(arg);
} else if (cmd) {
  console.error("usage: release.mjs next [--bump=patch|minor|major] | set <version>");
  process.exit(1);
}
