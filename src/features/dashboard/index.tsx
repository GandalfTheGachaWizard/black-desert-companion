import { useEffect, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Coins, Crosshair, Feather, Gem, Shield, ShieldHalf, Sparkles, Swords, Timer, Users, Check } from "lucide-react";
import { Bar, Card, Chip, Empty, Loading, PageHeader, RemoteImg, Select, cx } from "@/components/ui";
import { navigate } from "@/app/router";
import { ago, duration, int, pct, silver, timeFmt, dayTimeFmt } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import { useSettings } from "@/store/settings";
import { isDone, nextReset, useProfile } from "@/store/profile";
import { itemIcon, itemIconFallback } from "@/services/marketService";
import { GearWheel, useActiveCharacter, useGearWorth } from "@/features/character/api";
import { useCharacter } from "@/features/character/store";
import { useCharView } from "@/features/character/derived";
import { BRACKETS, bracketOf, classByGid, SPEC_NAMES } from "@/features/character/logic";
import { useNextWar, useUpcomingBosses } from "@/features/bosses/api";
import { useMarketMovers, useWatchlistSummary } from "@/features/market/api";
import { useGrindPicks, useMyGear } from "@/features/grind/api";
import { useLife } from "@/features/lifeskill/store";
import { loadTiers, placements, SPEC_LABEL, useTiers } from "@/features/classes/tiers";
import { ClassIcon } from "@/features/classes/ClassIcon";

export default function Dashboard() {
  const family = useSettings((s) => s.familyName);
  const chars = useCharacter((s) => s.characters);
  const mainKey = useCharacter((s) => s.mainKey);
  const setChar = useCharacter((s) => s.set);
  return (
    <div className="space-y-4 pb-4">
      <PageHeader title={family ? `${family} · Family Dashboard` : "Family Dashboard"} subtitle="Your main character, today's bosses, best grind spots and market at a glance.">
        {chars.length > 0 && (
          <Select className="w-72" value={mainKey ?? ""} onChange={(v) => setChar({ mainKey: v })}
            options={chars.map((c) => ({ id: c.key, label: `${c.name || classByGid(c.classId)?.name || "Character"} · Lv ${c.level || "?"} ${classByGid(c.classId)?.name ?? ""}` }))} />
        )}
      </PageHeader>
      <TopTiles />
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 max-[1350px]:grid-cols-2">
        <GearCard />
        <BossesCard />
        <PicksCard />
      </div>
      <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 max-[1350px]:grid-cols-2">
        <MarketCard />
        <LifeskillCard />
        <TodayCard />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ top tiles
function TopTiles() {
  const ch = useActiveCharacter();
  const worth = useGearWorth();
  const bosses = useUpcomingBosses(1);
  const war = useNextWar();
  const now = useNow(1000);
  const next = bosses[0];
  const gs = ch ? Math.round((ch.stats.ap + ch.stats.aap) / 2 + ch.stats.dp) : null;
  return (
    <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))] gap-4 max-[1350px]:grid-cols-4">
      <Card hero className="max-[1350px]:col-span-4" bodyClass="flex items-center gap-4 px-4 py-3">
        {ch ? (
          <>
            <ClassIcon paId={ch.paId} size={40} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] text-ink-2"><b className="text-ink">{ch.name}</b> · Lv {ch.level} {SPEC_NAMES[ch.spec]} {ch.className} · <span className="text-ink-3">{ch.preset}</span></div>
              <div className="mt-1 flex gap-6">
                <BigStat icon={<Swords size={15} />} label="AP" value={ch.stats.ap} />
                <BigStat icon={<Sparkles size={15} />} label="AAP" value={ch.stats.aap} />
                <BigStat icon={<Shield size={15} />} label="DP" value={ch.stats.dp} />
              </div>
            </div>
          </>
        ) : (
          <div className="flex w-full items-center gap-3 text-ink-2">
            <Users size={22} className="text-gold" />
            <span>No character yet. Import your Garmoth character or enter your gear in the Character Planner.</span>
            <button type="button" className="btn-gold ml-auto" onClick={() => navigate("character")}>Set up</button>
          </div>
        )}
      </Card>
      <Tile icon={<Gem size={18} />} label="Gear Score" value={gs ? int(gs) : "–"} sub={ch ? "(AP + AAP) / 2 + DP" : "no character"} onClick={() => navigate("character")} />
      <Tile icon={<Coins size={18} />} label="Gear Worth" value={worth.loading ? "…" : worth.total ? silver(worth.total) : "–"} sub={worth.source === "garmoth" ? `Garmoth valuation${worth.unpriced ? ` · ${worth.unpriced} without a value` : ""}` : worth.priced || worth.unpriced ? `${worth.priced} priced${worth.unpriced ? `, ${worth.unpriced} not on market` : ""}` : "market value of your pieces"} onClick={() => navigate("character")} />
      <Tile icon={<Timer size={18} />} label="Next World Boss" value={next ? duration(next.when - now) : "–"} sub={next ? `${next.bosses.map((b) => b.name).join(" & ")} · ${timeFmt(new Date(next.when))}` : "loading schedule…"} onClick={() => navigate("bosses")} />
      <Tile icon={<ShieldHalf size={18} />} label={war ? (war.when <= now ? `${war.kind} · live` : `Next ${war.kind}`) : "Next war"} value={war ? (war.when <= now ? duration(war.endsAt - now) : duration(war.when - now)) : "–"} sub={war ? `${war.label} · ${dayTimeFmt(new Date(war.when))}` : "set your war schedule in World Boss Timer"} onClick={() => navigate("bosses")} />
    </div>
  );
}

function BigStat({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[11.5px] text-ink-2"><span className="text-gold">{icon}</span>{label}</div>
      <div className="num title-display text-[28px] font-semibold leading-tight text-gold-hi">{value || "–"}</div>
    </div>
  );
}

function Tile({ icon, label, value, sub, onClick }: { icon: ReactNode; label: string; value: ReactNode; sub: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="card flex min-w-0 items-start gap-3 p-4 text-left transition-colors hover:border-gold/50">
      <div className="mt-0.5 text-gold">{icon}</div>
      <div className="min-w-0">
        <div className="truncate text-[11.5px] text-ink-2">{label}</div>
        <div className="num title-display truncate text-[22px] font-semibold leading-tight text-ink">{value}</div>
        <div className="truncate text-[11px] text-ink-3" title={sub}>{sub}</div>
      </div>
    </button>
  );
}

// ------------------------------------------------------------------ gear
function GearCard() {
  const ch = useActiveCharacter();
  const mainKey = useCharacter((s) => s.mainKey);
  const { preset, stats } = useCharView(mainKey);
  const sc = stats?.score ?? preset?.score;
  const ap = bracketOf(BRACKETS.ap, ch?.stats.ap ?? 0);
  const rows: [ReactNode, string, number | null | undefined][] = [
    [<Swords size={14} />, "Attack Power", ch?.stats.ap], [<Sparkles size={14} />, "Awakening AP", ch?.stats.aap], [<Shield size={14} />, "Defense Power", ch?.stats.dp],
    [<Crosshair size={14} />, "Accuracy", ch?.stats.accuracy], [<Feather size={14} />, "Evasion", ch?.stats.evasion], [<ShieldHalf size={14} />, "Damage Reduction", ch?.stats.dr],
    [<Swords size={14} />, "Monster AP", sc?.monsterap],
  ];
  return (
    <Card title="Gear & Progression" actions={<button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => navigate("character")}>Open planner</button>}>
      {!ch || !preset ? <Empty title="No character yet">Import a public Garmoth character or add one manually in the Character Planner.</Empty> : (
        <div className="flex items-center gap-4">
          <div className="shrink-0"><GearWheel gear={preset.gear} size={250} compact classPaId={ch.paId} onSlotClick={() => navigate("character")} /></div>
          <div className="min-w-0 flex-1 space-y-1.5">
            {rows.filter(([, , v]) => v !== undefined && v !== null).map(([ic, l, v]) => (
              <div key={l} className="flex items-center gap-2 text-[13px]"><span className="text-gold/70">{ic}</span><span className="text-ink-2">{l}</span><span className="num ml-auto font-semibold">{int(v)}</span></div>
            ))}
            {ap.next && (
              <div className="pt-2">
                <div className="mb-1 flex justify-between text-[11.5px] text-ink-2"><span>AP bracket +{ap.current?.bonus ?? 0}</span><span>{ap.toNext} AP to +{ap.next.bonus}</span></div>
                <Bar value={ap.progress} max={1} />
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ bosses
function BossesCard() {
  const list = useUpcomingBosses(5);
  const now = useNow(1000);
  return (
    <Card title="World Bosses" actions={<button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => navigate("bosses")}>Timer</button>} bodyClass="space-y-1.5 p-3">
      {!list.length ? <Loading label="Loading schedule…" /> : list.map((sp, i) => (
        <div key={sp.key} className={cx("flex items-center gap-3 rounded-md p-1.5", i === 0 && "bg-gold-tint")}>
          <div className="flex -space-x-2">{sp.bosses.map((b) => <RemoteImg key={b.id} src={b.image} className="size-10 rounded-full border border-gold/50 bg-frame object-cover" />)}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium">{sp.bosses.map((b) => b.name).join(" & ")}</div>
            <div className="text-[11.5px] text-ink-3">{dayTimeFmt(new Date(sp.when))}</div>
          </div>
          <div className={cx("num text-[14px] font-semibold", i === 0 ? "text-gold-hi" : "text-ink-2")}>{sp.when <= now ? "now" : duration(sp.when - now, i === 0)}</div>
        </div>
      ))}
    </Card>
  );
}

// ------------------------------------------------------------------ grind picks
function PicksCard() {
  const gear = useMyGear();
  const picks = useGrindPicks(gear.ap, gear.dp, 5);
  return (
    <Card title="Grind picks for your gear" actions={<button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => navigate("grind", { view: "spots" })}>All spots</button>} bodyClass="space-y-1 p-3">
      {!gear.ap ? <Empty title="Add your gear">Set up your character (or type your AP/DP on Grind Spots) to get spots you're ready for.</Empty>
        : !picks.length ? <Empty title="No spot fits yet">No live spot is within reach of {gear.ap} AP; check Grind Spots for the closest ones.</Empty>
        : (
          <>
            <div className="mb-1 truncate text-[11.5px] text-ink-3">{gear.label}</div>
            {picks.map((p, i) => (
              <button key={p.id} type="button" onClick={() => navigate("grind", { view: "spots", spot: p.id })} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-elevated">
                <span className="num w-4 text-[11px] text-ink-3">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{p.name}</div>
                  <div className="truncate text-[11.5px] text-ink-3">{p.category || "—"} · {p.ap ?? "?"} AP / {p.dp ?? "?"} DP · {p.fit}</div>
                </div>
                <span className="num text-[13px] font-semibold text-gold-hi">{silver(p.silverHr)}/h</span>
              </button>
            ))}
          </>
        )}
    </Card>
  );
}

// ------------------------------------------------------------------ market
function MarketCard() {
  const w = useWatchlistSummary(7);
  const movers = useMarketMovers(5);
  return (
    <Card title="Marketplace" actions={<button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => navigate("market")}>Open tracker</button>} bodyClass="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 p-3">
      <div className="min-w-0">
        <div className="section-label mb-1.5">Watchlist</div>
        {w.loading ? <Loading /> : !w.rows.length ? <div className="text-[12.5px] text-ink-3">Add items to your watchlist in the Marketplace Tracker.</div> : w.rows.map((r) => (
          <button key={`${r.id}:${r.sid}`} type="button" onClick={() => navigate("market", { item: r.id })} className="flex w-full items-center gap-2 rounded px-1 py-1 text-left hover:bg-elevated">
            <RemoteImg src={itemIcon(r.id)} className="size-6 rounded" fallback={<RemoteImg src={itemIconFallback(r.id)} className="size-6 rounded" />} />
            <span className="min-w-0 flex-1 truncate text-[12.5px]">{r.favorite && <span className="text-gold">★ </span>}{r.name}</span>
            <span className="num text-[12.5px]">{silver(r.price)}</span>
            <span className={cx("num w-14 text-right text-[11.5px]", (r.change24h ?? 0) > 0 ? "text-good" : (r.change24h ?? 0) < 0 ? "text-bad" : "text-ink-3")}>{pct(r.change24h)}</span>
          </button>
        ))}
      </div>
      <div className="min-w-0">
        <div className="section-label mb-1.5">Hot right now</div>
        {!movers.length ? <Loading /> : movers.map((m) => (
          <div key={m.id} className="flex items-center gap-2 py-1 text-[12.5px]">
            {m.up ? <ArrowUpRight size={14} className="shrink-0 text-good" /> : <ArrowDownRight size={14} className="shrink-0 text-bad" />}
            <span className="min-w-0 flex-1 truncate">{m.name}</span>
            <span className="num">{silver(m.price)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ life skills
function LifeskillCard() {
  const top = useLife((s) => s.lastTop);
  return (
    <Card title="Best life-skill crafts" actions={<button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => navigate("lifeskill", { view: "best" })}>All crafts</button>} bodyClass="space-y-1 p-3">
      {!top.length ? <Empty title="Not ranked yet">Open Life Skills once: it prices every recipe on the Marketplace Tracker and keeps the best here.</Empty> : (
        <>
          <div className="mb-1 truncate text-[11.5px] text-ink-3">At your mastery, products that sell 1,000+ a day · ranked {ago(top[0].at)}</div>
          {top.map((c, i) => (
            <button key={c.id} type="button" onClick={() => navigate("lifeskill", { view: "planner", product: c.id })} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-elevated">
              <span className="num w-4 text-[11px] text-ink-3">{i + 1}</span>
              <RemoteImg src={itemIcon(c.id)} className="size-6 rounded" fallback={<RemoteImg src={itemIconFallback(c.id)} className="size-6 rounded" />} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">{c.name}</div>
                <div className="truncate text-[11.5px] capitalize text-ink-3">{c.skill}</div>
              </div>
              <span className="num text-[13px] font-semibold text-gold-hi">{silver(c.perHour)}/h</span>
            </button>
          ))}
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ today
function TodayCard() {
  const { routines, toggleRoutine, buffs } = useProfile();
  const now = useNow(30_000);
  const ch = useActiveCharacter();
  const tiers = useTiers();
  useEffect(() => void loadTiers(), []);
  const pl = ch ? placements(tiers.lists, ch.paId, ch.spec === "awak" || ch.spec === "succ" ? ch.spec : "") : [];
  const active = buffs.filter((b) => b.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt);
  return (
    <Card title="Today" bodyClass="space-y-3 p-3">
      <div>
        <div className="section-label mb-1">Daily & weekly</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {routines.map((r) => {
            const done = isDone(r, now);
            return (
              <button key={r.id} type="button" onClick={() => toggleRoutine(r.id)} className="flex items-center gap-1.5 rounded px-1 py-0.5 text-left text-[12.5px] hover:bg-elevated" title={`Resets ${dayTimeFmt(new Date(nextReset(r.period, now)))}`}>
                <span className={cx("grid size-3.5 shrink-0 place-items-center rounded-sm border", done ? "border-good bg-good/20 text-good" : "border-line")}>{done && <Check size={10} />}</span>
                <span className={cx("truncate", done && "text-ink-3 line-through")}>{r.name}</span>
                {r.period === "weekly" && <span className="ml-auto text-[10px] text-ink-3">wk</span>}
              </button>
            );
          })}
        </div>
      </div>
      {active.length > 0 && (
        <div>
          <div className="section-label mb-1">Buffs</div>
          <div className="flex flex-wrap gap-1.5">{active.map((b) => <Chip key={b.id} tone={b.expiresAt - now < 15 * 60_000 ? "warn" : "good"}>{b.name} · {duration(b.expiresAt - now, false)}</Chip>)}</div>
        </div>
      )}
      {ch && pl.length > 0 && (
        <div>
          <div className="section-label mb-1">{ch.className} in tier lists</div>
          {pl.slice(0, 3).map((p, i) => (
            <div key={i} className="flex items-center gap-2 text-[12.5px]">
              <b className="w-16 shrink-0 truncate" style={{ color: p.color || undefined }}>{p.tier}</b>
              <span className="min-w-0 flex-1 truncate text-ink-2" title={p.list.title}>{p.list.title}</span>
              <span className="text-[11px] text-ink-3">{SPEC_LABEL[p.spec] ?? p.spec}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}