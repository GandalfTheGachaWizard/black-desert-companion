import { useEffect, type ReactNode } from "react";
import { Calculator, Gem, History as HistoryIcon, Layers, Sparkles } from "lucide-react";
import { ErrorBox, PageHeader, SourceNote, SubTabs } from "@/components/ui";
import { setParams, useRoute } from "@/app/router";
import { ago } from "@/lib/format";
import data from "@/data/enhancing.json";
import { useEnhancing, type EnhTab } from "./store";
import { useEnhanceables, useMaterialPrices } from "./data";
import { Simulator } from "./Simulator";
import { Caphras, CronCost, History, Planner } from "./Tabs";

const TABS: { id: EnhTab; route: string; label: string; icon: ReactNode }[] = [
  { id: "sim", route: "simulator", label: "Enhancement Simulator", icon: <Sparkles size={14} /> },
  { id: "planner", route: "failstack", label: "Failstack Planner", icon: <Layers size={14} /> },
  { id: "caphras", route: "caphras", label: "Caphras Calculator", icon: <Gem size={14} /> },
  { id: "cron", route: "cron", label: "Cron Cost Estimator", icon: <Calculator size={14} /> },
  { id: "history", route: "history", label: "Enhancing History", icon: <HistoryIcon size={14} /> },
];

export default function EnhancingPage() {
  const tab = useEnhancing((s) => s.tab);
  const set = useEnhancing((s) => s.set);
  const route = useRoute();
  const { error, reload, db } = useEnhanceables();
  const prices = useMaterialPrices();

  // #/gear?tab=caphras selects a sub-tab
  useEffect(() => {
    const t = TABS.find((x) => x.route === route.params.tab || x.id === route.params.tab);
    if (t && t.id !== useEnhancing.getState().tab) set({ tab: t.id });
  }, [route.params.tab, set]);

  return (
    <div className="flex h-full min-h-[640px] flex-col">
      <PageHeader title="Gear & Enhancing" subtitle="Garmoth's enhancement tables, chance formula and cron costs with live Central Market prices." />
      <SubTabs value={tab} onChange={(v) => { set({ tab: v }); setParams({ tab: TABS.find((t) => t.id === v)!.route }); }}
        options={TABS.map((t) => ({ id: t.id, label: t.label, icon: t.icon }))} />
      {error && <div className="mb-3"><ErrorBox error={error} onRetry={reload} /></div>}
      <div className="flex min-h-0 flex-1 flex-col">
        {tab === "sim" && <Simulator />}
        {tab === "planner" && <Planner />}
        {tab === "caphras" && <Caphras />}
        {tab === "cron" && <CronCost />}
        {tab === "history" && <History />}
      </div>
      <SourceNote stale={prices.stale || db?.stale}>
        Tables: Garmoth (snapshot {ago(Date.parse(data.takenAt))}) · items & crons: api.garmoth.com · prices: arsha.io{prices.fetchedAt ? ` (${ago(prices.fetchedAt)})` : ""}
      </SourceNote>
    </div>
  );
}
