import { create } from "zustand";
import { getText } from "./http";
import { log, REPO } from "./diagnostics";

/**
 * New-version reminder: the latest GitHub release (api.github.com, checked at launch and every 6 h, cached 1 h) is
 * compared with this build's version (package.json). A newer one shows a banner in the top bar and one notification
 * per version; "Later" hides the banner for that version only.
 */
export const APP_VERSION = __APP_VERSION__;
const LATEST = REPO.replace("https://github.com/", "https://api.github.com/repos/") + "/releases/latest";
const DISMISS_KEY = "bdc-ui:updateDismissed";

export interface Release { version: string; url: string; name: string; publishedAt: string; notes: string }
interface UpdateState { latest: Release | null; dismissed: string; checkedAt: number; error: string | null }
const hasStorage = typeof localStorage !== "undefined";
export const useUpdate = create<UpdateState>()(() => ({ latest: null, dismissed: hasStorage ? localStorage.getItem(DISMISS_KEY) ?? "" : "", checkedAt: 0, error: null }));

/** "v0.10.1" → [0, 10, 1]; pre-release / build suffixes are ignored. */
export function parseVersion(v: string): number[] {
  return v.trim().replace(/^v/i, "").split(/[-+]/)[0].split(".").map((x) => Number.parseInt(x, 10) || 0);
}
/** a > b ? 1 : a < b ? -1 : 0, numerically per component (0.10.0 > 0.9.9). */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export async function checkForUpdate(force = false): Promise<Release | null> {
  try {
    const r = await getText(LATEST, { ttl: force ? 0 : 3600, force });
    const j = JSON.parse(r.body) as { tag_name?: string; html_url?: string; name?: string; published_at?: string; body?: string; draft?: boolean; prerelease?: boolean };
    if (!j.tag_name || j.draft || j.prerelease) { useUpdate.setState({ checkedAt: Date.now(), error: null }); return null; }
    const rel: Release = { version: j.tag_name.replace(/^v/i, ""), url: j.html_url ?? `${REPO}/releases/latest`, name: j.name ?? j.tag_name, publishedAt: j.published_at ?? "", notes: j.body ?? "" };
    useUpdate.setState({ latest: rel, checkedAt: Date.now(), error: null });
    return rel;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    useUpdate.setState({ checkedAt: Date.now(), error: msg });
    log("info", "update", `update check failed: ${msg}`);
    return null;
  }
}

export const isNewer = (rel: Release | null) => !!rel && compareVersions(rel.version, APP_VERSION) > 0;

export function dismissUpdate(version: string) {
  if (hasStorage) localStorage.setItem(DISMISS_KEY, version);
  useUpdate.setState({ dismissed: version });
}

/** The release to announce, or null (none newer, or "Later" was clicked for it). */
export function useAvailableUpdate(): Release | null {
  const { latest, dismissed } = useUpdate();
  return isNewer(latest) && latest!.version !== dismissed ? latest : null;
}
