import { useEffect } from "react";
import { Coins, Hammer, Leaf, Crown, Sailboat } from "lucide-react";
import { Loading, PageHeader, SourceNote, SubTabs } from "@/components/ui";
import { setParams, useRoute } from "@/app/router";
import { useLifeData } from "./data";
import { useLife, type LifeView } from "./store";
import { LifeSettingsButton } from "./widgets";
import { BestSilver } from "./Best";
import { Planner } from "./Planner";
import { Gathering } from "./Gathering";
import { Royal } from "./Royal";
import { Sailing } from "./Sailing";

const VIEWS: LifeView[] = ["best", "planner", "gathering", "sailing", "royal"];

export default function LifeskillPage() {
  const d = useLifeData();
  const view = useLife((s) => s.view);
  const set = useLife((s) => s.set);
  const route = useRoute();
  // #/lifeskill?view=planner&product=<id>
  useEffect(() => {
    const v = route.params.view as LifeView | undefined;
    if (v && VIEWS.includes(v)) set({ view: v });
    if (route.params.product && Number.isFinite(Number(route.params.product))) set({ view: "planner", product: Number(route.params.product), modes: {} });
  }, [route.params, set]);
  return (
    <div className="flex h-full min-h-[640px] flex-col">
      <PageHeader title="Life Skills" subtitle="Best silver per hour for cooking, alchemy, processing, gathering and the Royal Workshop, priced on the Marketplace Tracker; ship upgrade planner for sailing.">
        <LifeSettingsButton />
      </PageHeader>
      <SubTabs<LifeView> value={view} onChange={(v) => { set({ view: v }); setParams({ view: v }); }}
        options={[
          { id: "best", label: "Best silver / hour", icon: <Coins size={14} /> },
          { id: "planner", label: "Crafting planner", icon: <Hammer size={14} /> },
          { id: "gathering", label: "Gathering", icon: <Leaf size={14} /> },
          { id: "sailing", label: "Sailing", icon: <Sailboat size={14} /> },
          { id: "royal", label: "Royal Workshop", icon: <Crown size={14} /> },
        ]} />
      {!d ? <Loading label="Loading recipes…" /> : view === "best" ? <BestSilver d={d} /> : view === "planner" ? <Planner d={d} /> : view === "gathering" ? <Gathering d={d} /> : view === "sailing" ? <Sailing /> : <Royal d={d} />}
      <SourceNote>Recipes, yields, mastery tables and gathering data: BDO Workshop (bdoworkshop.com){d ? `, snapshot ${d.takenAt.slice(0, 10)}` : ""} · prices: Marketplace Tracker (arsha.io) with your tax settings</SourceNote>
    </div>
  );
}
