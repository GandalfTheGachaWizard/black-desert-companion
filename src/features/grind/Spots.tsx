import { useMemo, useState, type ReactNode } from "react";
import { ExternalLink, Coins, Trash2, Shield, Sparkles, Swords, Clover } from "lucide-react";
import { Bar, Card, Checkbox, Chip, Empty, Modal, NumberField, PillGroup, RemoteImg, SearchInput, Select, Toggle, cx } from "@/components/ui";
import { garmothImg } from "@/features/character/garmoth";
import { openUrl } from "@/services/platform";
import { navigate } from "@/app/router";
import { int, silver } from "@/lib/format";
import { useSettings } from "@/store/settings";
import { useGrind } from "./store";
import { buffGroup, ECOLOGY, SPECIAL_BUFFS, useDropBuffs, useGrindData, useSpotRows } from "./data";
import { useMyGear } from "./api";
import { PREMADE } from "@/features/mechanics/data";
import { amountFactor, dropTime, rateFactor, crowd, fit, isDead, lootProfile, mechanics, relatedGuides, risk, sortRows, tags, totalApText, type Fit, type SortKey, type SpotRow } from "./logic";

const PREMADE_LIST = Object.entries(PREMADE).filter(([, p]) => p.kind !== "other").map(([slug, p]) => ({ slug, title: `${p.title} ${p.sources.map((s) => s.title).join(" ")}`, category: "", p }));

const SORTS: { id: SortKey; label: string }[] = [
  { id: "fit", label: "Best for my gear" }, { id: "silver", label: "Silver / hour" }, { id: "trash", label: "Trash / hour" },
  { id: "ap", label: "Lowest AP first" }, { id: "pop", label: "Most played" },
];

export function SpotBrowser() {
  const st = useGrind();
  const { rows } = useSpotRows();
  const gear = useMyGear();
  const cats = useMemo(() => [...new Map(rows.filter((r) => r.category).map((r) => [r.category, r.catSort])).entries()].sort((a, b) => a[1] - b[1]).map(([c]) => c), [rows]);
  const list = useMemo(() => {
    const t = st.search.trim().toLowerCase();
    const out = rows.filter((r) => {
      if (isDead(r) && !st.showDead && st.category !== "Dead") return false;
      if (st.category && r.category !== st.category) return false;
      if (t && !r.name.toLowerCase().includes(t) && !r.zone.toLowerCase().includes(t)) return false;
      return true;
    }).map((row) => ({ row, fit: fit(row, gear.ap, gear.dp) }))
      .filter((x) => !st.readyOnly || !gear.ap || x.fit.status === "ready" || x.fit.status === "over");
    return sortRows(out, st.sort, !!gear.ap);
  }, [rows, st.search, st.category, st.showDead, st.readyOnly, st.sort, gear.ap, gear.dp]);
  const sel = list.find((x) => x.row.id === st.selected) ?? list[0] ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput className="w-64" value={st.search} onChange={(v) => st.set({ search: v })} placeholder="Search spot or zone…" />
        <Select className="w-44" value={st.category} onChange={(v) => st.set({ category: v })} options={[{ id: "", label: "All categories" }, ...cats.map((c) => ({ id: c, label: c }))]} />
        <Select className="w-44" value={st.sort} onChange={(v) => st.set({ sort: v })} options={SORTS} />
        <Toggle checked={st.readyOnly} onChange={(v) => st.set({ readyOnly: v })} label="Only spots I can do" />
        <Toggle checked={st.showDead} onChange={(v) => st.set({ showDead: v })} label="Show dead/old" />
        <GearBox />
      </div>
      <BuffBar />
      <div className="grid min-h-0 flex-1 grid-cols-[380px_minmax(0,1fr)] gap-4 max-[1400px]:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="min-h-0" bodyClass="overflow-auto p-1.5">
          {!list.length ? <Empty title="No spot matches these filters" /> : list.map(({ row, fit: f }) => (
            <button key={row.id} type="button" onClick={() => st.set({ selected: row.id })}
              className={cx("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-elevated", sel?.row.id === row.id && "bg-gold-tint")}>
              <RemoteImg src={garmothImg(row.iconImg)} className="size-8 shrink-0 rounded border border-line" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">{row.name}</div>
                <div className="truncate text-[11.5px] text-ink-3">
                  <span style={{ color: row.catColor || undefined }}>{row.category || "—"}</span> · {row.ap ?? "?"} AP / {row.dp ?? "?"} DP
                </div>
                {totalApText(row) && <div className="num truncate text-[11px] text-ink-3" title="Garmoth's total AP needed – total AP cap, and total DP">{totalApText(row)}</div>}
              </div>
              <div className="shrink-0 text-right">
                <div className="num text-[13px] font-semibold text-gold-hi">{silver(row.silverHr)}/h</div>
                {f.badge && <div className={cx("text-[11px]", toneText(f.tone))}>{f.badge}</div>}
              </div>
            </button>
          ))}
        </Card>
        <div className="min-h-0 overflow-auto pr-1">{sel ? <Brief row={sel.row} f={sel.fit} ap={gear.ap} dp={gear.dp} /> : <Card><Empty title="Pick a spot" /></Card>}</div>
      </div>
      <div className="text-[11px] text-ink-3">{list.length} spots</div>
    </div>
  );
}

export const toneText = (t: Fit["tone"]) => (t === "good" ? "text-good" : t === "bad" ? "text-bad" : t === "warn" ? "text-warn" : t === "info" ? "text-info" : "text-ink-2");

function GearBox() {
  const gear = useMyGear();
  const st = useGrind();
  return (
    <div className="ml-auto flex items-center gap-2 text-[12px] text-ink-2">
      {gear.source === "character" && <span title="Main character from the Character Planner">{gear.label}</span>}
      {gear.source !== "character" && (
        <>
          <span>My AP</span><NumberField className="h-8 w-16" value={st.manualAp} onChange={(v) => st.set({ manualAp: Math.max(0, Math.round(v)) })} placeholder="AP" />
          <span>DP</span><NumberField className="h-8 w-16" value={st.manualDp} onChange={(v) => st.set({ manualDp: Math.max(0, Math.round(v)) })} placeholder="DP" />
        </>
      )}
      <Checkbox checked={st.useManual} onChange={(v) => st.set({ useManual: v })} label={<span title="Ignore the Character Planner and use the numbers typed here">manual</span>} />
      {gear.source === "none" && <button type="button" className="btn-ghost h-7 px-1.5 text-[12px] text-gold" onClick={() => navigate("character")}>Set up character</button>}
    </div>
  );
}

function Brief({ row, f, ap, dp }: { row: SpotRow; f: Fit; ap: number | null; dp: number | null }) {
  const region = useSettings((s) => s.region);
  const st = useGrind();
  const lp = lootProfile(row), cr = crowd(row), rk = risk(row), mech = mechanics(row), tg = tags(row);
  return (
    <div className="space-y-4">
      <Card hero bodyClass="space-y-2">
        <div className="flex items-start gap-3">
          <RemoteImg src={garmothImg(row.iconImg)} className="size-12 shrink-0 rounded border border-gold/40" />
          <div className="min-w-0 flex-1">
            <h2 className="title-display text-[22px] font-semibold leading-tight text-gold-hi">{row.name}</h2>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {row.category && <Chip tone="gold">{row.category}</Chip>}
              {row.zone && <Chip>{row.zone}</Chip>}
              <Chip tone={rk.tone}>{rk.label}</Chip>
              <Chip tone={cr.tone}>{cr.label}</Chip>
              {tg.map((t) => <Chip key={t} tone="info">{t}</Chip>)}
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" className="btn" onClick={() => { st.set({ view: "tracker", activeSpot: row.id }); }} title="Log a session at this spot"><Swords size={14} />Track</button>
            <button type="button" className="btn" onClick={() => openUrl(row.url)}><ExternalLink size={14} />Garmoth</button>
          </div>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card bodyClass="p-3"><Tile icon={<Coins size={18} />} label="Silver / hour" value={`≈ ${silver(row.silverHr)}`} sub={`${region.toUpperCase()} prices, after tax, with your drop buffs`} /></Card>
        <Card bodyClass="p-3"><Tile icon={<Trash2 size={18} />} label="Trash / hour" value={int(row.trashHr)} sub={`${int(row.baseTrashHr)} without buffs` + (row.highTrash ? ` · high tier ${int(row.highTrash)}` : "")} /></Card>
        <Card bodyClass="p-3"><Tile icon={<Shield size={18} />} label="Recommended" value={`${row.ap ?? "?"} / ${row.dp ?? "?"}`} sub="AP / DP" /></Card>
        <Card bodyClass="p-3"><Tile icon={<Swords size={18} />} label="Total AP needed – cap" value={row.totalAp || row.cap ? `${row.totalAp ? int(row.totalAp) : "?"}–${row.cap ? int(row.cap) : "?"}` : "–"}
          sub={row.totalDp ? `Total DP ${int(row.totalDp)} · from Garmoth` : "Garmoth has no total AP for this spot"} /></Card>
      </div>
      <Card title="Your fit">
        {f.status === "unknown" ? <div className="text-ink-2">Set up your main character in the Character Planner (or type your AP/DP above) to compare your gear with this spot.</div> : (
          <div className="space-y-2.5">
            <div className={cx("text-[16px] font-semibold", toneText(f.tone))}>{f.label}</div>
            {([["AP", ap, row.ap], ["DP", dp, row.dp]] as const).map(([n, mine, rec]) => !rec || !mine ? null : (
              <div key={n} className="grid grid-cols-[32px_minmax(0,1fr)_90px] items-center gap-3 text-[12.5px]">
                <span className="text-ink-2">{n}</span>
                <Bar value={Math.min(mine / rec, 1.3)} max={1.3} tone={mine >= rec ? "good" : mine >= rec - 15 ? "warn" : "bad"} />
                <span className="num text-right">{mine} / {rec}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card title="What to expect">
        {mech.length ? <ul className="space-y-1.5">{mech.map((m) => <li key={m} className="flex gap-2"><Sparkles size={13} className="mt-1 shrink-0 text-gold/70" /><span>{m}</span></li>)}</ul>
          : <div className="text-ink-2">No special mechanics reported for this spot.</div>}
      </Card>
      <Card title="Loot profile" bodyClass="space-y-3">
        <div>{lp.label}</div>
        <div className="grid grid-cols-[50px_minmax(0,1fr)_110px] items-center gap-3 text-[12px] text-ink-2">
          <span>Trash</span><Bar value={lp.trashShare} max={1} /><span className="num text-right">{Math.round(lp.trashShare * 100)}% of silver</span>
        </div>
        {lp.topRares.length > 0 && (
          <div>
            <div className="section-label mb-1.5">Most valuable drops</div>
            {lp.topRares.map((i) => (
              <div key={i.key} className="flex items-center gap-2 py-0.5 text-[13px]">
                <RemoteImg src={garmothImg(i.img)} className="size-6 rounded" />
                <span className="min-w-0 flex-1 truncate">{i.name}</span>
                <span className="num text-ink-3">{rate(i.rate)}/h</span>
                <span className="num w-20 text-right text-gold-hi">{silver(i.value)}/h</span>
              </div>
            ))}
          </div>
        )}
      </Card>
      <ZoneGuides row={row} />
      <Card title="Average drops per hour" actions={<span className="text-[11px] text-ink-3">community base rate → with your buffs</span>} bodyClass="p-0">
        <table className="tbl text-[12.5px]">
          <thead><tr><th>Item</th><th className="text-right">Base /hr</th><th className="text-right">With buffs /hr</th><th className="text-right">Drops</th><th className="text-right">Price</th><th className="text-right">Silver/hr</th></tr></thead>
          <tbody>
            {[...row.items].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map((i) => (
              <tr key={i.key}>
                <td><div className="flex items-center gap-2"><RemoteImg src={garmothImg(i.img)} className="size-5 rounded" /><span className={i.trash ? "font-semibold" : undefined}>{i.name}</span>{i.trash && <span className="text-[10.5px] text-ink-3">trash</span>}{i.taxed && <span className="text-[10.5px] text-ink-3">taxed</span>}{i.price < 0 && <span className="text-[10.5px] text-ink-3">cost</span>}</div></td>
                <td className="num text-right text-ink-3">{rate(i.baseRate)}</td>
                <td className="num text-right">{rate(i.rate)}</td>
                <td className="num text-right text-[11.5px] text-ink-2">{dropTime(i.rate)}</td>
                <td className="num text-right">{silver(i.price)}</td>
                <td className={cx("num text-right", i.value < 0 ? "text-bad" : "text-gold-hi")}>{silver(i.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="text-[11px] text-ink-3">Community data: {int(row.sessions)} sessions, {int(row.hours)} hours ({row.start} → {row.end}) · Garmoth grind tracker</div>
    </div>
  );
}

const rate = (r: number) => (r >= 100 ? int(r) : r >= 10 ? r.toFixed(1) : r >= 1 ? r.toFixed(2) : r > 0 ? r.toPrecision(2) : "0");

/** Which drop buffs are running; every spot's silver/hr and drops/hr follow it. */
function BuffBar() {
  const st = useGrind();
  const b = useDropBuffs();
  const [open, setOpen] = useState(false);
  const scroll = ["no loot scroll", "Loot scroll Lv.1", "Loot scroll Lv.2"][st.buffScroll];
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-frame/60 px-3 py-1.5 text-[12.5px]">
      <Clover size={15} className="text-gold" />
      <span className="text-ink-2">Drop buffs:</span>
      <span className="num font-semibold text-gold-hi">+{b.rate}% drop rate</span>
      <span className="text-ink-3">(×{rateFactor(b.rate).toFixed(2)} rare drops)</span>
      <span className="num font-semibold text-gold-hi">+{b.amount}% drop amount</span>
      <span className="text-ink-3">(×{amountFactor(b.amount).toFixed(2)} trash)</span>
      <span className="truncate text-ink-3">· {[scroll, st.buffAgris && (st.buffCoin ? "Agris + Golden coin" : "Agris"), st.buffEcology && `Ecology ${st.buffEcology}%`, ...b.list.map((x) => x.name)].filter(Boolean).join(", ")}</span>
      <button type="button" className="btn ml-auto h-7" onClick={() => setOpen(true)}>Choose buffs</button>
      <BuffPicker open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function BuffPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const st = useGrind();
  const all = useGrindData((s) => s.data.buffs) ?? [];
  const b = useDropBuffs();
  const list = all.filter((x) => !SPECIAL_BUFFS.has(x.id) && (st.buffEvents || x.permanent || st.buffIds.includes(x.id)));
  const toggle = (id: number) => {
    const me = all.find((x) => x.id === id)!;
    const g = buffGroup(me);
    const sameGroup = new Set(all.filter((x) => buffGroup(x) === g).map((x) => x.id));
    st.set({ buffIds: st.buffIds.includes(id) ? st.buffIds.filter((x) => x !== id) : [...st.buffIds.filter((x) => !sameGroup.has(x)), id] });
  };
  return (
    <Modal open={open} onClose={onClose} width="max-w-3xl" title={<span>Drop buffs <span className="ml-2 text-[13px] font-normal text-ink-2">+{b.rate}% rate · +{b.amount}% amount</span></span>}
      footer={<><button type="button" className="btn-ghost mr-auto" onClick={() => st.set({ buffScroll: 2, buffAgris: false, buffCoin: false, buffIds: [], buffEcology: 0 })}>Reset to Garmoth default</button><button type="button" className="btn" onClick={onClose}>Done</button></>}>
      <div className="space-y-4 text-[13px]">
        <div className="text-[12px] text-ink-3">
          Garmoth's community rates are measured without buffs. Item drop <b>rate</b> multiplies every non-trash drop; item drop <b>amount</b> (loot scrolls, Agris) multiplies trash.
          Garmoth's own site assumes a Lv.2 loot scroll.
        </div>
        <div className="grid grid-cols-[150px_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
          <span className="text-ink-2">Loot scroll</span>
          <PillGroup value={String(st.buffScroll) as "0" | "1" | "2"} onChange={(v) => st.set({ buffScroll: Number(v) as 0 | 1 | 2 })}
            options={[{ id: "0", label: "None" }, { id: "1", label: "Lv.1 (+50% amount)" }, { id: "2", label: "Lv.2 (+100% amount)" }]} />
          <span className="text-ink-2">Agris</span>
          <div className="flex flex-wrap gap-4">
            <Toggle checked={st.buffAgris} onChange={(v) => st.set({ buffAgris: v, buffCoin: v && st.buffCoin })} label="Agris Fever (+150% amount)" />
            <Toggle checked={st.buffCoin} onChange={(v) => st.set({ buffCoin: v, buffAgris: v || st.buffAgris })} label="Golden Blessing of Agris (+100%)" />
          </div>
          <span className="text-ink-2">Ecology knowledge</span>
          <Select className="w-40" value={String(st.buffEcology)} onChange={(v) => st.set({ buffEcology: Number(v) })} options={ECOLOGY.map((e) => ({ id: String(e), label: e ? `+${e}% drop rate` : "none" }))} />
        </div>
        <div>
          <div className="mb-2 flex items-center gap-3">
            <span className="section-label">Drop rate buffs</span>
            <Toggle checked={st.buffEvents} onChange={(v) => st.set({ buffEvents: v })} label="Show event buffs" />
            {st.buffIds.length > 0 && <button type="button" className="btn-ghost ml-auto h-7 text-[12px]" onClick={() => st.set({ buffIds: [] })}>Clear</button>}
          </div>
          <div className="grid max-h-[46vh] grid-cols-2 gap-1 overflow-auto pr-1">
            {list.map((x) => {
              const on = st.buffIds.includes(x.id);
              return (
                <button key={x.id} type="button" onClick={() => toggle(x.id)}
                  className={cx("flex items-center gap-2 rounded-md border px-2 py-1 text-left", on ? "border-gold/70 bg-gold-tint" : "border-line hover:bg-elevated")}>
                  <RemoteImg src={garmothImg(x.img)} className="size-6 shrink-0 rounded" />
                  <span className={cx("min-w-0 flex-1 truncate", on && "text-gold-hi")}>{x.name}</span>
                  <span className="num shrink-0 text-[11.5px] text-ink-2">
                    {[x.rate && `+${x.rate}%`, x.uncapped && `+${x.uncapped}% uncapped`, x.amount && `+${x.amount}% amount`].filter(Boolean).join(" · ")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Tile({ icon, label, value, sub }: { icon: ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 text-gold">{icon}</div>
      <div className="min-w-0">
        <div className="text-[11.5px] text-ink-2">{label}</div>
        <div className="num title-display text-[22px] font-semibold leading-tight text-gold-hi">{value}</div>
        <div className="truncate text-[11px] text-ink-3">{sub}</div>
      </div>
    </div>
  );
}

/** Pre-made cheat sheets of Garmoth guides about this spot's zone. */
function ZoneGuides({ row }: { row: SpotRow }) {
  const rel = relatedGuides(row.name, PREMADE_LIST);
  if (!rel.length) return null;
  return (
    <Card title="Zone guides" actions={<span className="text-[11px] text-ink-3">pre-made cheat sheets</span>} bodyClass="space-y-3">
      {rel.map(({ slug, p }) => (
        <div key={slug} className="rounded-md border border-line bg-frame/50 p-3">
          <div className="flex items-center gap-2">
            <Sparkles size={13} className="text-gold" />
            <span className="font-semibold text-gold-hi">{p.title}</span>
            <button type="button" className="btn-ghost ml-auto h-6 px-1.5 text-[11.5px]" onClick={() => navigate("mechanics", { guide: slug })}>Open sheet</button>
          </div>
          {p.brief.summary && <div className="mt-1 text-[12.5px] text-ink-2">{p.brief.summary}</div>}
          {p.brief.requirements.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1.5">{p.brief.requirements.slice(0, 4).map((r) => <Chip key={r} tone="gold">{r}</Chip>)}</div>}
          {p.brief.encounters.slice(0, 2).map((e) => (
            <div key={e.name} className="mt-2 text-[12.5px]">
              <div className="font-medium">{e.name}</div>
              <ul className="ml-4 list-disc text-ink-2">{e.mechanics.slice(0, 3).map((m) => <li key={m}>{m}</li>)}</ul>
              {e.danger && <div className="text-bad">{e.danger}</div>}
            </div>
          ))}
        </div>
      ))}
    </Card>
  );
}