import { useMemo, useState } from "react";
import { Anchor, Check, Coins, Info, RotateCcw, Sailboat } from "lucide-react";
import { Card, Chip, NumberField, Pill, PillGroup, cx } from "@/components/ui";
import { int } from "@/lib/format";
import { ItemIcon } from "@/features/market/Inspector";
import { useLife } from "./store";
import { SortTh, sortBy, useTableSort } from "./widgets";
import { allocate, BASE_SHIP, planRows, ROUTE_GROUPS, SAIL, summarize, type PlanRow, type SailResource } from "./sailingLogic";

const SOURCE_TONE: Record<string, "gold" | "info" | "good" | "warn" | "epic" | undefined> = {
  bartering: "info", crow_shop: "gold", daily_sailies: "good", weekly_sailies: "good", khan_loot: "epic", fishing: "info", vendor: undefined, exploration_quest: "good", node: "warn",
};
const days = (d: number | null) => (d === null ? "–" : d === 0 ? "done" : d === 1 ? "1 day" : `${int(d)} days`);

function Sources({ r }: { r: SailResource }) {
  const tip = [...r.notes, r.exchange].filter(Boolean).join("\n");
  return (
    <span className="flex flex-wrap items-center gap-1" title={tip}>
      {r.sources.map((s) => <Chip key={s} tone={SOURCE_TONE[s]}>{SAIL.sourceLabels[s] ?? s}{s === "bartering" && r.barterTier ? ` T${r.barterTier}` : ""}</Chip>)}
      {tip && <Info size={12} className="text-ink-3" />}
    </span>
  );
}

/** Ship upgrades (sailing): what a Carrack, its gear or a Panokseon still needs, Crow Coins and quest days. */
export function Sailing() {
  const st = useLife();
  const s = st.sail;
  const set = (p: Partial<typeof s>) => st.set({ sail: { ...s, ...p } });
  const route = SAIL.ships.find((x) => x.id === s.route) ?? SAIL.ships[0];
  const rows = useMemo(() => planRows(route, s.have), [route, s.have]);
  const sum = useMemo(() => summarize(rows), [rows]);
  const parts = useMemo(() => allocate(route, s.have), [route, s.have]);
  const { sort, toggle } = useTableSort("sailing", { key: "days", desc: true });
  const sorted = useMemo(() => sortBy<PlanRow>(s.hideDone ? rows.filter((r) => r.remaining > 0) : rows, [
    { id: "name", get: (r) => r.res.name, text: true },
    { id: "required", get: (r) => r.required },
    { id: "have", get: (r) => r.have },
    { id: "remaining", get: (r) => r.remaining },
    { id: "crow", get: (r) => r.crowCost },
    { id: "days", get: (r) => (r.remaining ? r.days ?? 1e9 : -1) },
  ], sort), [rows, sort, s.hideDone]);
  const [confirmReset, setConfirmReset] = useState(false);
  const setHave = (id: string, v: number) => set({ have: { ...s.have, [id]: Math.max(0, Math.round(v)) } });

  const haveCell = (r: PlanRow, cap = r.required) => (
    <span className="inline-flex items-center gap-1">
      <NumberField className="h-7 w-16 text-right" value={s.have[r.res.id] ?? 0} onChange={(v) => setHave(r.res.id, v)} />
      <button type="button" className={cx("btn-ghost h-7 px-1", r.remaining === 0 ? "text-good" : "text-ink-3 hover:text-good")} title="Mark as complete" onClick={() => setHave(r.res.id, Math.max(cap, s.have[r.res.id] ?? 0))}><Check size={13} /></button>
    </span>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {ROUTE_GROUPS.map((g) => (
          <div key={g.label} className="flex flex-wrap items-center gap-1.5">
            <span className="section-label mr-0.5">{g.label}</span>
            {g.ids.map((id) => { const r = SAIL.ships.find((x) => x.id === id)!; return <Pill key={id} on={route.id === id} onClick={() => set({ route: id })}>{r.name.replace(/^Panokseon /, "")}</Pill>; })}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-3 max-[1100px]:grid-cols-2">
        <Card hero bodyClass="space-y-1.5">
          <div className="flex items-center gap-2 text-[12px] text-ink-2"><Sailboat size={14} className="text-gold" />{route.name}{route.base && <span className="text-ink-3">· from {BASE_SHIP[route.base] ?? route.base}</span>}</div>
          <div className="num title-display text-[26px] font-semibold leading-none text-gold-hi">{Math.floor(sum.progress * 100)}%</div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full bg-gold" style={{ width: `${sum.progress * 100}%` }} /></div>
          <div className="text-[11.5px] text-ink-3">{sum.done} of {sum.total} materials complete</div>
        </Card>
        <Card bodyClass="space-y-1">
          <div className="flex items-center gap-2 text-[12px] text-ink-2"><Coins size={14} className="text-gold" />Crow Coins to buy the rest</div>
          <div className="num title-display text-[24px] font-semibold text-gold-hi">{int(sum.crowCoins)}</div>
          <div className="text-[11.5px] text-ink-3">for materials sold at the Crow's Nest</div>
        </Card>
        <Card bodyClass="space-y-1">
          <div className="flex items-center gap-2 text-[12px] text-ink-2"><Anchor size={14} className="text-gold" />Sailing quests only</div>
          <div className="num title-display text-[24px] font-semibold text-gold-hi">{sum.questDays === null ? "–" : days(sum.questDays)}</div>
          <div className="text-[11.5px] text-ink-3">daily + weekly quests{sum.noQuest > 0 && `; ${sum.noQuest} materials have no quest source`}</div>
        </Card>
        <Card bodyClass="flex h-full flex-col justify-center gap-2 text-[12.5px]">
          <PillGroup<"parts" | "all"> value={s.view} onChange={(v) => set({ view: v })} options={[{ id: "parts", label: "By part" }, { id: "all", label: "All materials" }]} />
          <label className="flex items-center gap-2 text-ink-2"><input type="checkbox" className="accent-[var(--color-gold)]" checked={s.hideDone} onChange={(e) => set({ hideDone: e.target.checked })} />Hide completed</label>
          {confirmReset ? (
            <span className="flex items-center gap-1.5 text-ink-2">Clear all counts?
              <button type="button" className="btn h-7 px-2 hover:text-bad" onClick={() => { set({ have: {} }); setConfirmReset(false); }}>Clear</button>
              <button type="button" className="btn-ghost h-7 px-2" onClick={() => setConfirmReset(false)}>Cancel</button>
            </span>
          ) : <button type="button" className="btn-ghost h-7 w-fit px-1.5 text-[12px]" onClick={() => setConfirmReset(true)}><RotateCcw size={12} />Reset my counts</button>}
        </Card>
      </div>

      <div className="min-h-0 flex-1 overflow-auto pr-1">
        {s.view === "all" ? (
          <Card bodyClass="p-0">
            <table className="tbl text-[12.5px]">
              <thead><tr>
                <SortTh id="name" text sort={sort} onSort={toggle}>Material</SortTh>
                <th>Where to get it</th>
                <SortTh id="required" sort={sort} onSort={toggle} className="text-right">Need</SortTh>
                <SortTh id="have" sort={sort} onSort={toggle} className="text-right">Have</SortTh>
                <SortTh id="remaining" sort={sort} onSort={toggle} className="text-right">Missing</SortTh>
                <SortTh id="crow" sort={sort} onSort={toggle} className="text-right">Crow Coins</SortTh>
                <SortTh id="days" sort={sort} onSort={toggle} className="text-right">Quest days</SortTh>
              </tr></thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.res.id} className={cx(r.remaining === 0 && "opacity-55")}>
                    <td><span className="flex min-w-0 items-center gap-2"><ItemIcon id={r.res.item} size={26} /><span className="truncate font-medium">{r.res.name}</span></span></td>
                    <td><Sources r={r.res} /></td>
                    <td className="num text-right">{int(r.required)}</td>
                    <td className="text-right">{haveCell(r)}</td>
                    <td className={cx("num text-right font-semibold", r.remaining ? "text-ink" : "text-good")}>{r.remaining ? int(r.remaining) : "✓"}</td>
                    <td className="num text-right text-gold-hi">{r.crowCost === null ? "–" : r.remaining ? int(r.crowCost) : "0"}</td>
                    <td className="num text-right text-ink-2" title={r.perDay ? `${r.res.daily ?? 0}/day + ${r.res.weekly ?? 0}/week from quests` : "No daily/weekly quest gives this"}>{r.remaining ? days(r.days) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 max-[1300px]:grid-cols-1">
            {route.sections.map((sec, i) => {
              const lines = sec.needs.map(([id, n]) => {
                const r = rows.find((x) => x.res.id === id)!;
                const got = parts[i].get(id) ?? 0;
                return { r, n, got };
              }).filter((l) => !s.hideDone || l.got < l.n);
              const need = sec.needs.reduce((a, [, n]) => a + n, 0), got = sec.needs.reduce((a, [id]) => a + (parts[i].get(id) ?? 0), 0);
              if (s.hideDone && !lines.length) return null;
              return (
                <Card key={sec.label} title={<span className="flex items-center gap-2">{sec.item && <ItemIcon id={sec.item} size={22} />}{sec.label}</span>}
                  actions={<span className={cx("num text-[12px]", got >= need ? "text-good" : "text-ink-2")}>{Math.floor((got / need) * 100)}%</span>} bodyClass="p-0">
                  <table className="tbl text-[12.5px]">
                    <tbody>
                      {lines.map(({ r, n, got: g }) => (
                        <tr key={r.res.id} className={cx(g >= n && "opacity-55")}>
                          <td className="max-w-0"><span className="flex min-w-0 items-center gap-2"><ItemIcon id={r.res.item} size={24} /><span className="truncate">{r.res.name}</span></span>
                            <div className="mt-0.5 pl-8"><Sources r={r.res} /></div></td>
                          <td className="num w-24 text-right"><span className={cx("font-semibold", g >= n ? "text-good" : "text-ink")}>{int(g)}</span><span className="text-ink-3"> / {int(n)}</span></td>
                          <td className="w-28 text-right">{haveCell(r)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      <div className="text-[11px] text-ink-3">
        Your counts are shared by every route (a material you own counts once per route). Requirements, sources, Crow Coin prices and quest yields: BDO Workshop Carrack Resource Management ({SAIL.takenAt.slice(0, 10)}). Ship materials can't be traded on the Central Market.
      </div>
    </div>
  );
}
