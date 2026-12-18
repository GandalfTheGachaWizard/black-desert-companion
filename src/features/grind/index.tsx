import { useEffect } from "react";
import { Map as MapIcon, Timer } from "lucide-react";
import { PageHeader, SourceNote, SubTabs } from "@/components/ui";
import { setParams, useRoute } from "@/app/router";
import { ago } from "@/lib/format";
import { useGrind, type GrindView } from "./store";
import { useGrindData } from "./data";
import { useMyGear } from "./api";
import { SpotBrowser } from "./Spots";
import { Tracker } from "./Tracker";

export default function GrindPage() {
  const view = useGrind((s) => s.view);
  const set = useGrind((s) => s.set);
  const route = useRoute();
  const d = useGrindData();
  const gear = useMyGear();

  // #/grind?view=spots&spot=<id>
  useEffect(() => {
    const p = route.params;
    if (p.view === "spots" || p.view === "tracker") set({ view: p.view });
    if (p.spot && Number.isFinite(Number(p.spot))) set({ selected: Number(p.spot), search: "", category: "", readyOnly: false });
  }, [route.params, set]);

  return (
    <div className="flex h-full min-h-[640px] flex-col">
      <PageHeader title="Grind Spots" subtitle={gear.ap ? `Ranked for your gear: ${gear.label}` : "Every Garmoth combat spot with community silver/hr; add your gear for personal picks."} />
      <SubTabs<GrindView> value={view} onChange={(v) => { set({ view: v }); setParams({ view: v }); }}
        options={[{ id: "spots", label: "Spot Browser", icon: <MapIcon size={14} /> }, { id: "tracker", label: "Session Tracker", icon: <Timer size={14} /> }]} />
      {view === "spots" ? <SpotBrowser /> : <Tracker />}
      <SourceNote stale={d.stale}>
        Garmoth grind tracker ({d.live ? `live, ${ago(d.fetchedAt)}` : `snapshot ${d.data.takenAt.slice(0, 10)}`}){d.pricesAt ? ` · region prices ${ago(d.pricesAt)}` : ""}
        {d.error && !d.live ? ` · live data unavailable: ${d.error}` : ""}
      </SourceNote>
    </div>
  );
}
