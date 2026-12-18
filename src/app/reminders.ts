import { registerBackground } from "./background";
import { useProfile, isDone, nextReset } from "@/store/profile";
import { notify } from "@/services/notificationService";
import { APP_VERSION, checkForUpdate, isNewer } from "@/services/updates";

/** Buff expiry warnings (15 min before) and a reminder 1 h before a daily/weekly reset for unfinished routines. */
registerBackground("reminders", 30_000, () => {
  const now = Date.now();
  const p = useProfile.getState();
  for (const b of p.buffs) {
    const left = b.expiresAt - now;
    if (left > 0 && left <= 15 * 60_000) notify(`${b.name} ends in ${Math.ceil(left / 60_000)} min`, "Extend it from the dashboard if you still need it.", { kind: "buff", dedupeKey: `buff:${b.id}:${b.expiresAt}` });
  }
  for (const r of p.routines) {
    const reset = nextReset(r.period, now);
    if (!isDone(r, now) && reset - now <= 3600_000) notify(`${r.name} not done yet`, `${r.period === "daily" ? "Daily" : "Weekly"} reset in ${Math.ceil((reset - now) / 60_000)} min.`, { kind: "routine", dedupeKey: `routine:${r.id}:${reset}`, push: false, sound: false });
  }
});

/** New version on GitHub: banner in the top bar (TopBar) plus one notification per version (remembered across launches). */
registerBackground("update-check", 6 * 3600_000, async () => {
  const rel = await checkForUpdate();
  if (!rel || !isNewer(rel)) return;
  const key = "bdc-ui:updateNotified";
  if (localStorage.getItem(key) === rel.version) return;
  localStorage.setItem(key, rel.version);
  notify(`Black Desert Companion ${rel.version} is available`, `You have ${APP_VERSION}. Open the top-bar banner to download it.`, { kind: "system", dedupeKey: `update:${rel.version}`, sound: false });
});
