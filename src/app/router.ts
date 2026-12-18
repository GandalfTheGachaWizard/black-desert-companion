import { useSyncExternalStore } from "react";

/** Hash router: #/market?item=721003 → { page: "market", params: { item: "721003" } }. */
export type PageId =
  | "dashboard" | "character" | "gear" | "market" | "bosses" | "lifeskill" | "grind" | "classes" | "mechanics" | "settings";

export interface Route { page: PageId; params: Record<string, string> }

const PAGES: PageId[] = ["dashboard", "character", "gear", "market", "bosses", "lifeskill", "grind", "classes", "mechanics", "settings"];

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, "");
  const [path, query] = h.split("?");
  const page = (PAGES.includes(path as PageId) ? path : "dashboard") as PageId;
  return { page, params: Object.fromEntries(new URLSearchParams(query ?? "")) };
}

// Reopen on the page the app was closed on (desktop-app behaviour); an explicit #/page in the URL wins.
const LAST = "bdc-ui:lastPage";
if (!window.location.hash.replace(/^#\/?/, "")) {
  const last = localStorage.getItem(LAST);
  if (last && PAGES.includes(last as PageId)) history.replaceState(null, "", `#/${last}`);
}
let current = parse();
const listeners = new Set<() => void>();
window.addEventListener("hashchange", () => {
  current = parse();
  localStorage.setItem(LAST, current.page);
  listeners.forEach((l) => l());
});

export function navigate(page: PageId, params: Record<string, string | number | undefined> = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
  const s = q.toString();
  window.location.hash = `/${page}${s ? "?" + s : ""}`;
}

/** Replace params of the current page without adding history noise. */
export function setParams(params: Record<string, string | number | undefined>) {
  const merged = { ...current.params, ...params };
  const q = new URLSearchParams(Object.entries(merged).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
  const s = q.toString();
  history.replaceState(null, "", `#/${current.page}${s ? "?" + s : ""}`);
  current = parse();
  listeners.forEach((l) => l());
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}