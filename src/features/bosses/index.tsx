import { useEffect, useMemo, useState } from "react";
import { Bell, BellOff, Check, Copy, RefreshCw } from "lucide-react";
import { Card, Checkbox, Chip, Empty, Modal, PageHeader, RemoteImg, Select, SourceNote, Stepper, Toggle, cx } from "@/components/ui";
import { ago } from "@/lib/format";
import { useAsync, useNow } from "@/lib/hooks";
import { copyText } from "@/services/notificationService";
import { bossImage, bossName } from "@/services/garmoth/core";
import { REGIONS, useSettings, type Region } from "@/store/settings";
import { useWars } from "./wars";
import { WarSchedule } from "./WarSchedule";
import { ensureSchedule, getFieldCalls, getGreater, greaterRates, useBossData } from "./data";
import { useBosses, type Layer } from "./store";
import { DAY_LABELS, discordSpawn, discordWar, gridSlot, spawnsBetween, upcoming, warsBetween, type Spawn } from "./schedule";

const DAY = 86_400_000;
// Garmoth's per-boss colours (boss timer `z_`)
const TONE: Record<string, string> = { red: "#f56565", blue: "#4299e1", purple: "#9f7aea", orange: "#ed8936", teal: "#38b2ac", green: "#48bb78", brown: "#a0785a", yellow: "#ecc94b" };
const BOSS_TONE: Record<string, string> = {
  kzarka: "red", karanda: "blue", kutum: "purple", nouver: "orange", vell: "teal", garmoth: "red", offin: "green", quint: "brown", muraka: "green",
  pigking: "yellow", uturi: "blue", sangoon: "green", bulgasal: "red", rawrrawr: "orange",
};
const bossColor = (id: string) => TONE[BOSS_TONE[id] ?? ""] ?? "#C8A256";
const LAYER: Record<Layer, { label: string; color: string }> = {
  world: { label: "World Bosses", color: "#C8A256" },
  field: { label: "Field Bosses", color: "#38b2ac" },
  node: { label: "Node War", color: "#9f7aea" },
  conquest: { label: "Conquest War", color: "#f56565" },
};
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayTime = (ms: number) => new Date(ms).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });

function countdown(ms: number): string {
  if (ms <= 0) return "Spawned";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const hms = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, "0")).join(":");
  return d ? `${d}d ${hms}` : hms;
}
function Countdown({ when, className }: { when: number; className?: string }) {
  const now = useNow(1000);
  return <span className={cx("num", className)}>{countdown(when - now)}</span>;
}

export default function BossesPage() {
  useEffect(ensureSchedule, []);
  const data = useBossData();
  const st = useSettings();
  const now = useNow(30_000);
  const minute = Math.floor(now / 60_000) * 60_000;
  const next = useMemo(() => upcoming(data.schedule, st.region, minute, 4, 15 * 60_000), [data.schedule, st.region, minute]);
  const greater = useAsync((f) => getGreater(st.region, f), [st.region]);
  const rates = useMemo(() => greaterRates(greater.data ?? []), [greater.data]);

  return (
    <div className="flex flex-col gap-4 pb-2">
      <PageHeader title="World Boss Timer" subtitle="Garmoth's boss schedule in your local time, with alerts for bosses and guild wars.">
        <Clocks />
      </PageHeader>

      {/* top strip */}
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-ink-2">Region</span>
          <Select value={st.region} onChange={(v) => st.set({ region: v as Region })} options={REGIONS} className="w-36" />
        </div>
        <Toggle checked={st.pushNotifications} onChange={(v) => st.set({ pushNotifications: v })} label="Notifications" />
        <Toggle checked={st.soundAlerts} onChange={(v) => st.set({ soundAlerts: v })} label="Sound" />
        <Toggle checked={st.warn15m} onChange={(v) => st.set({ warn15m: v })} label="15-min warning" />
        <div className="flex items-center gap-2" title="Main alert, minutes before spawn (0 = only at spawn)">
          <span className="text-[13px] text-ink-2">Alert</span>
          <Stepper value={st.bossWarnMinutes} onChange={(v) => st.set({ bossWarnMinutes: v })} min={0} max={60} />
          <span className="text-[13px] text-ink-2">min before</span>
        </div>
        <button type="button" className="btn-ghost ml-auto h-8 px-2 text-[12px]" onClick={() => void data.load(true)} title="Re-read the schedule from garmoth.com">
          <RefreshCw size={13} className={cx(data.loading && "animate-spin")} />Schedule
        </button>
      </div>

      {/* hero row */}
      <div className="grid grid-cols-4 gap-4 @max-[940px]:grid-cols-2 @max-[520px]:grid-cols-1">
        {next.map((sp, i) => <HeroCard key={sp.key} sp={sp} first={i === 0} rates={rates} />)}
      </div>

      {/* main split */}
      <div className="grid grid-cols-[minmax(0,1fr)_340px] gap-4 @max-[900px]:grid-cols-1">
        <WeekGrid now={now} />
        <AlertQueue now={minute} />
      </div>

      <SourceNote stale={data.stale}>
        Schedule: {data.live ? <>garmoth.com/boss-timer ({data.fetchedAt ? ago(data.fetchedAt) : "cached"})</> : <>bundled Garmoth snapshot ({data.schedule.takenAt?.slice(0, 10)}){data.error ? ` · live refresh failed: ${data.error}` : ""}</>}
        {" · "}greater-boss share: Garmoth community votes, last {greater.data?.length ?? 0} spawns · field bosses: Garmoth channel calls.
        {" "}Boss locations and loot are not published by Garmoth, so they're not shown.
      </SourceNote>
    </div>
  );
}

function Clocks() {
  const now = useNow(1000);
  const d = new Date(now);
  const utc = d.toLocaleTimeString("en-GB", { timeZone: "UTC" });
  const local = d.toLocaleTimeString("en-GB");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <div className="flex items-center gap-4 text-right">
      <div><div className="text-[11px] uppercase tracking-wider text-ink-3">UTC</div><div className="num text-[18px] font-semibold">{utc}</div></div>
      <div><div className="text-[11px] uppercase tracking-wider text-ink-3">Local · {tz}</div><div className="num text-[18px] font-semibold text-gold-hi">{local}</div></div>
    </div>
  );
}

function HeroCard({ sp, first, rates }: { sp: Spawn; first: boolean; rates: Record<string, { greater: number; total: number }> }) {
  const muted = useBosses((s) => s.muted);
  const toggle = useBosses((s) => s.toggleMute);
  const accent = bossColor(sp.bosses[0]);
  return (
    <div className={cx("card relative overflow-hidden p-0", first && "card-hero")}>
      <div className="pointer-events-none absolute inset-0 opacity-[.12]" style={{ background: `radial-gradient(circle at 80% 0%, ${accent}, transparent 70%)` }} />
      <div className="relative flex h-[92px] items-end justify-center gap-1 border-b border-line bg-gradient-to-b from-black/10 to-black/40">
        {sp.bosses.map((b) => <RemoteImg key={b} src={bossImage(b)} alt={bossName(b)} className={cx("h-[88px] object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,.7)]", sp.bosses.length > 1 && "max-w-[48%]")} />)}
      </div>
      <div className="relative space-y-1.5 p-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-bold">{sp.bosses.map(bossName).join(" & ")}</div>
            <div className="text-[12px] text-ink-2">{dayTime(sp.when)} local</div>
          </div>
          <div className="flex gap-1">
            {sp.bosses.map((b) => {
              const off = muted.includes(b);
              return (
                <button key={b} type="button" onClick={() => toggle(b)} title={`${bossName(b)} alerts ${off ? "off" : "on"} (click to toggle)`}
                  className={cx("grid size-7 place-items-center rounded-md border", off ? "border-line text-ink-3" : "border-gold/50 bg-gold/10 text-gold-hi")}>
                  {off ? <BellOff size={14} /> : <Bell size={14} />}
                </button>
              );
            })}
          </div>
        </div>
        <Countdown when={sp.when} className={cx("block text-[24px] font-bold leading-none", first ? "text-gold-hi" : "text-ink")} />
        <div className="flex min-h-[22px] flex-wrap gap-1.5">
          {sp.bosses.map((b) => {
            const r = rates[b];
            return r?.total ? <Chip key={b} tone="epic" title={`${r.greater} of the last ${r.total} ${bossName(b)} spawns were voted Greater on Garmoth`}>{bossName(b)} greater {Math.round((r.greater / r.total) * 100)}%</Chip> : null;
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- weekly grid

const ROW = 26; // px per hour
function WeekGrid({ now }: { now: number }) {
  const schedule = useBossData((s) => s.schedule);
  const region = useSettings((s) => s.region);
  const wars = useWars((s) => s.wars);
  const layers = useBosses((s) => s.layers);
  const setB = useBosses((s) => s.set);
  const field = useAsync((f) => getFieldCalls(region, f), [region]);
  const [warsOpen, setWarsOpen] = useState(false);
  const nowSlot = gridSlot(now, now)!;

  type Block = { key: string; layer: Layer; day: number; minute: number; dur: number; label: string; title: string; color: string };
  const blocks = useMemo(() => {
    const from = now - 8 * DAY, to = now + 8 * DAY;
    const out: Block[] = [];
    for (const sp of spawnsBetween(schedule, region, from, to)) {
      const s = gridSlot(sp.when, now);
      if (s) out.push({ key: sp.key, layer: "world", ...s, dur: 30, label: sp.bosses.map(bossName).join(" · "), title: `${sp.bosses.map(bossName).join(" & ")} · ${dayTime(sp.when)}`, color: bossColor(sp.bosses[0]) });
    }
    for (const w of warsBetween(wars, from, to)) {
      const layer: Layer = w.kind === "Node War" ? "node" : "conquest";
      const s = gridSlot(w.when, now);
      if (s) out.push({ key: w.key, layer, ...s, dur: (w.endsAt - w.when) / 60_000, label: w.label, title: `${w.label} · ${hhmm(w.when)}–${hhmm(w.endsAt)}`, color: LAYER[layer].color });
    }
    for (const c of field.data ?? []) {
      const s = gridSlot(c.at, now);
      if (s) out.push({ key: `f:${c.boss}:${c.channel}:${c.at}`, layer: "field", ...s, dur: 20, label: bossName(c.boss), title: `${bossName(c.boss)} called on ${c.channel || "?"}${c.hp !== null ? ` · ${c.hp}% HP` : ""} · ${dayTime(c.at)}`, color: LAYER.field.color });
    }
    return out.filter((b) => layers[b.layer]);
  }, [schedule, region, wars, field.data, layers, now]);

  return (
    <Card title="Weekly Schedule" bodyClass="p-3"
      actions={
        <div className="flex flex-wrap items-center gap-3">
          {(Object.keys(LAYER) as Layer[]).map((l) => (
            <span key={l} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: LAYER[l].color }} />
              <Checkbox checked={layers[l]} onChange={(v) => setB({ layers: { ...layers, [l]: v } })} label={<span className="text-[12px]">{LAYER[l].label}</span>} />
            </span>
          ))}
        </div>
      }>
      <div className="grid grid-cols-[40px_repeat(7,minmax(0,1fr))] text-[11.5px]">
        <div />
        {DAY_LABELS.map((d, i) => (
          <div key={d} className={cx("pb-1.5 text-center font-semibold", i === nowSlot.day ? "text-gold-hi" : "text-ink-2")}>{d}{i === nowSlot.day && <span className="ml-1 rounded bg-gold/20 px-1 text-[10px] text-gold-hi">TODAY</span>}</div>
        ))}
      </div>
      <div className="max-h-[470px] overflow-y-auto pr-1" ref={(el) => { if (el && !el.dataset.scrolled) { el.dataset.scrolled = "1"; el.scrollTop = Math.max(0, (nowSlot.minute / 60 - 3) * ROW); } }}>
        <div className="relative grid grid-cols-[40px_repeat(7,minmax(0,1fr))]" style={{ height: 24 * ROW }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => <div key={h} className="num absolute right-2 -translate-y-1/2 text-[10.5px] text-ink-3" style={{ top: h * ROW }}>{h ? `${String(h).padStart(2, "0")}:00` : ""}</div>)}
          </div>
          {DAY_LABELS.map((d, di) => (
            <div key={d} className={cx("relative border-l border-line", di === nowSlot.day && "bg-gold/[.04]")}>
              {Array.from({ length: 24 }, (_, h) => <div key={h} className="absolute inset-x-0 border-t border-line/50" style={{ top: h * ROW }} />)}
              {blocks.filter((b) => b.day === di).map((b) => (
                <div key={b.key} title={b.title}
                  className={cx("absolute left-0.5 right-0.5 overflow-hidden rounded px-1 text-[10.5px] leading-[13px] text-white", b.layer !== "world" && "z-[1]")}
                  style={{ top: (b.minute / 60) * ROW, height: Math.max(15, (b.dur / 60) * ROW - 1), background: `${b.color}${b.layer === "world" ? "b3" : "59"}`, borderLeft: `3px solid ${b.color}` }}>
                  <span className="num opacity-80">{String(Math.floor(b.minute / 60)).padStart(2, "0")}:{String(b.minute % 60).padStart(2, "0")}</span> {b.label}
                </div>
              ))}
              {di === nowSlot.day && (
                <div className="pointer-events-none absolute inset-x-0 z-[2] border-t-2 border-bad" style={{ top: (nowSlot.minute / 60) * ROW }}>
                  <span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-bad" />
                  <span className="absolute right-0 -top-4 rounded bg-bad px-1 text-[9.5px] font-bold text-white">NOW</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11.5px] text-ink-3">
        <span>Times in your local zone. {field.data && !field.data.length && layers.field ? "No field boss called on Garmoth right now. " : ""}Wars follow your war schedule.</span>
        <button type="button" className="text-gold hover:text-gold-hi" onClick={() => setWarsOpen(true)}>Edit war times →</button>
        <Modal open={warsOpen} onClose={() => setWarsOpen(false)} title="War schedule" footer={<button type="button" className="btn" onClick={() => setWarsOpen(false)}>Done</button>}><WarSchedule /></Modal>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- alert queue

type QItem = { key: string; when: number; title: string; sub: string; text: string; muted: boolean; image?: string };
function AlertQueue({ now }: { now: number }) {
  const schedule = useBossData((s) => s.schedule);
  const region = useSettings((s) => s.region);
  const lead = useSettings((s) => s.bossWarnMinutes);
  const wars = useWars((s) => s.wars);
  const muted = useBosses((s) => s.muted);
  const [copied, setCopied] = useState<string | null>(null);
  const items = useMemo<QItem[]>(() => {
    const out: QItem[] = [];
    for (const sp of spawnsBetween(schedule, region, now, now + DAY)) {
      const names = sp.bosses.map(bossName);
      out.push({ key: sp.key, when: sp.when, title: names.join(" & "), sub: "World boss", text: discordSpawn(names, sp.when, region), muted: sp.bosses.every((b) => muted.includes(b)), image: bossImage(sp.bosses[0]) });
    }
    for (const w of warsBetween(wars, now, now + DAY)) {
      out.push({ key: w.key, when: w.when, title: w.label, sub: `Guild war · until ${hhmm(w.endsAt)}`, text: discordWar(w), muted: false });
    }
    return out.sort((a, b) => a.when - b.when);
  }, [schedule, region, wars, muted, now]);

  const copy = async (key: string, text: string) => {
    if (await copyText(text)) {
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    }
  };

  return (
    <Card title="Alert Queue · next 24 h" bodyClass="p-0"
      actions={items.length > 0 && (
        <button type="button" className="btn h-7 px-2 text-[12px]" onClick={() => copy("all", items.filter((i) => !i.muted).map((i) => i.text).join("\n"))} title="Copy every reminder as one Discord message">
          {copied === "all" ? <Check size={13} /> : <Copy size={13} />}Copy all
        </button>
      )}>
      {!items.length ? <div className="p-4"><Empty title="Nothing in the next 24 hours" /></div> : (
        <ul className="max-h-[530px] divide-y divide-line overflow-y-auto">
          {items.map((it) => (
            <li key={it.key} className={cx("flex items-center gap-3 px-3.5 py-2.5", it.muted && "opacity-50")}>
              <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-elevated">
                {it.image ? <RemoteImg src={it.image} className="h-full w-full object-cover object-top" /> : <span className="text-[17px]">🛡️</span>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold">{it.title}</div>
                <div className="truncate text-[11.5px] text-ink-3">
                  {hhmm(it.when)} · {it.muted ? "alerts off" : `alert ${lead ? hhmm(it.when - lead * 60_000) : "at spawn"}`} · {it.sub}
                </div>
              </div>
              <Countdown when={it.when} className="text-[12.5px] text-ink-2" />
              <button type="button" className="btn-ghost h-7 px-1.5" title={`Copy Discord reminder:\n${it.text}`} onClick={() => copy(it.key, it.text)}>
                {copied === it.key ? <Check size={14} className="text-good" /> : <Copy size={14} />}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-line px-3.5 py-2 text-[11px] text-ink-3">Copied reminders use Discord timestamps, so every reader sees their own time zone.</div>
    </Card>
  );
}