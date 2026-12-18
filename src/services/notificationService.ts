import { isTauri } from "./platform";
import { useAlerts } from "@/store/alerts";
import { useSettings } from "@/store/settings";

/**
 * One entry point for every alert: it lands in the Black Spirit drawer, and (if enabled) as an OS
 * notification and/or a short chime.
 */
export interface NotifyOptions {
  kind?: "boss" | "market" | "routine" | "buff" | "system";
  sound?: boolean; // default: settings.soundAlerts
  push?: boolean; // default: settings.pushNotifications
  dedupeKey?: string; // the same key never fires twice
}

let permissionAsked = false;

async function osNotify(title: string, body: string) {
  if (isTauri()) {
    const n = await import("@tauri-apps/plugin-notification");
    let ok = await n.isPermissionGranted();
    if (!ok && !permissionAsked) {
      permissionAsked = true;
      ok = (await n.requestPermission()) === "granted";
    }
    if (ok) n.sendNotification({ title, body });
    return;
  }
  if (!("Notification" in window)) return;
  if (Notification.permission === "default" && !permissionAsked) {
    permissionAsked = true;
    await Notification.requestPermission();
  }
  if (Notification.permission === "granted") new Notification(title, { body, icon: "/icon.svg" });
}

let ctx: AudioContext | null = null;
export function chime() {
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.5);
      o.connect(g).connect(ctx!.destination);
      o.start(t + i * 0.18);
      o.stop(t + i * 0.18 + 0.55);
    });
  } catch {
    /* audio unavailable */
  }
}

const fired = new Set<string>();

export function notify(title: string, body: string, opts: NotifyOptions = {}) {
  if (opts.dedupeKey) {
    if (fired.has(opts.dedupeKey)) return;
    fired.add(opts.dedupeKey);
  }
  const s = useSettings.getState();
  useAlerts.getState().push({ kind: opts.kind ?? "system", title, body });
  if (opts.push ?? s.pushNotifications) void osNotify(title, body).catch(() => undefined);
  if (opts.sound ?? s.soundAlerts) chime();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (isTauri()) {
      const c = await import("@tauri-apps/plugin-clipboard-manager");
      await c.writeText(text);
    } else {
      await navigator.clipboard.writeText(text);
    }
    return true;
  } catch {
    return false;
  }
}
