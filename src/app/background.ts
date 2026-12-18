import { useEffect } from "react";

/**
 * Background jobs registered by features (boss alerts, market refresh + price alerts, buff/routine reminders).
 * A feature calls registerBackground(fn) at module load; fn runs every `everyMs` and once at start.
 */
type Job = { name: string; everyMs: number; run: () => void | Promise<void> };
const jobs: Job[] = [];

export function registerBackground(name: string, everyMs: number, run: Job["run"]) {
  if (!jobs.some((j) => j.name === name)) jobs.push({ name, everyMs, run });
}

export function useBackground() {
  useEffect(() => {
    // feature modules that own background jobs (imported for their side effect)
    const loaders = [import("@/features/bosses/background"), import("@/features/market/background"), import("@/features/character/background"), import("./reminders")];
    const timers: number[] = [];
    Promise.allSettled(loaders).then(() => {
      for (const j of jobs) {
        const tick = () => Promise.resolve(j.run()).catch((e) => console.warn(`[bg:${j.name}]`, e));
        tick();
        timers.push(window.setInterval(tick, j.everyMs));
      }
    });
    return () => timers.forEach(clearInterval);
  }, []);
}
