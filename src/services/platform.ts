import { invoke } from "@tauri-apps/api/core";

/** Are we inside the Tauri shell (native HTTP/notifications) or a plain browser (dev proxy)? */
export const isTauri = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Open an http(s) link in the system browser (Tauri) or a new tab (browser/dev mode). */
export function openUrl(url: string): void {
  if (!/^https?:\/\//.test(url)) return;
  if (isTauri()) void invoke("open_url", { url }).catch(() => window.open(url, "_blank", "noopener"));
  else window.open(url, "_blank", "noopener");
}
