import { registerBackground } from "@/app/background";
import { useSettings } from "@/store/settings";
import { useMarket } from "./store";
import { refreshQuotes } from "./data";

/**
 * Runs on every page: refreshes watchlist quotes every `marketRefreshMin` minutes and checks price alerts
 * (refreshQuotes → checkAlerts). Quotes are disk-cached for 10 min, so short intervals force a refetch.
 */
registerBackground("market", 60_000, async () => {
  const every = Math.max(1, useSettings.getState().marketRefreshMin) * 60_000;
  const last = useMarket.getState().lastRefresh;
  if (Date.now() - last < every) return;
  await refreshQuotes(every < 10 * 60_000);
});
