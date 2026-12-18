import { registerBackground } from "@/app/background";
import { notify } from "@/services/notificationService";
import { bossName } from "@/services/garmoth/core";
import { useSettings } from "@/store/settings";
import { useWars } from "./wars";
import { ensureSchedule, useBossData } from "./data";
import { useBosses } from "./store";
import { spawnsBetween, warsBetween } from "./schedule";

/**
 * Every 15 s on every page: boss alerts at bossWarnMinutes before spawn, 15 min before (warn15m) and at spawn, for
 * non-muted bosses; the same for Node / Conquest war starts. Each (event, lead) fires once (dedupeKey). A check that
 * runs late (sleep, app closed) only fires alerts whose moment is under 2 minutes old.
 */
const LATE_MS = 120_000;

registerBackground("bosses", 15_000, () => {
  ensureSchedule();
  const now = Date.now();
  const st = useSettings.getState();
  const muted = new Set(useBosses.getState().muted);
  const leads = [...new Set([st.bossWarnMinutes, st.warn15m ? 15 : -1, 0].filter((m) => m >= 0))];
  const horizon = now + (Math.max(...leads) + 1) * 60_000;

  for (const sp of spawnsBetween(useBossData.getState().schedule, st.region, now - LATE_MS, horizon)) {
    const ids = sp.bosses.filter((b) => !muted.has(b));
    if (!ids.length) continue;
    const names = ids.map(bossName).join(" & ");
    for (const lead of leads) {
      const at = sp.when - lead * 60_000;
      if (now < at || now - at > LATE_MS) continue;
      notify(lead ? `${names} in ${lead} min` : `${names} spawning now`, `World boss · ${st.region.toUpperCase()} · ${new Date(sp.when).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`,
        { kind: "boss", dedupeKey: `boss:${sp.key}:${lead}` });
    }
  }
  for (const w of warsBetween(useWars.getState().wars, now - LATE_MS, horizon)) {
    for (const lead of leads) {
      const at = w.when - lead * 60_000;
      if (now < at || now - at > LATE_MS) continue;
      notify(lead ? `${w.label} in ${lead} min` : `${w.label} starting`, `Guild war · ${new Date(w.when).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`,
        { kind: "boss", dedupeKey: `${w.key}:${lead}` });
    }
  }
});