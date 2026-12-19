import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Copy, Download, Eraser, Link2, Pencil, Plus, RefreshCw, Star, Trash2, UserPlus } from "lucide-react";
import { Bar, Card, Empty, ErrorBox, Loading, Modal, NumberField, PageHeader, RemoteImg, Select, SourceNote, Toggle, cx } from "@/components/ui";
import { classIcon } from "@/services/garmoth/core";
import { itemIcon } from "@/services/marketService";
import { copyText, notify } from "@/services/notificationService";
import { ago, int, silver } from "@/lib/format";
import { useCharacter } from "./store";
import { useGarmoth, useGarmothData } from "./useGarmoth";
import { applyImport, syncAll, useCharView } from "./derived";
import { fetchCharacter, garmothImg } from "./garmoth";
import { useGearWorth } from "./api";
import { GearWheel, RARITY } from "./GearWheel";
import { SlotEditor } from "./SlotEditor";
import { CrystalPanel } from "./CrystalPanel";
import { PresetBar } from "./PresetBar";
import { removeBuffPreset, saveBuffPreset } from "./sync";
import { STAT_LABEL, SUB_STATS } from "./statLabels";
import {
  activeCrystals, BRACKETS, bracketOf, buffBody, CLASSES, isDirty, classByGid, enhLabel, SLOTS, slugFrom, SPEC_NAMES, VELLS_HEART,
  type Bracket, type Character, type Gear, type Preset, type Score, type SlotKey, type Spec,
} from "./logic";

export default function CharacterPage() {
  const st = useCharacter();
  const g = useGarmoth();
  const { char, idx, preset, stats, crystals, crystalPreset } = useCharView();
  const [editSlot, setEditSlot] = useState<SlotKey | null>(null);

  if (!st.characters.length) {
    return (
      <div>
        <PageHeader title="Character Planner" subtitle="Import a public Garmoth character or build one by hand." />
        <div className="mx-auto mt-10 max-w-xl"><Card hero title="Add your character"><AddCharacter big /></Card></div>
      </div>
    );
  }

  const cls = char ? classByGid(char.classId) : undefined;
  return (
    <div className="flex h-full min-h-[640px] flex-col @max-[1100px]:h-auto">
      <PageHeader title="Character Planner"
        subtitle={char ? <>{char.name || cls?.name} · Lv {char.level || "?"} {SPEC_NAMES[char.spec]} {cls?.name}{char.source === "garmoth" && char.syncedAt ? ` · Garmoth sync ${ago(char.syncedAt)}` : char.source === "manual" ? " · manual" : ""}</> : null}>
        <Toggle checked={st.autoSync} onChange={(v) => st.set({ autoSync: v })} label="Auto-sync on launch" title="Re-download Garmoth characters when the app starts (and every 6 h)" />
        {st.characters.some((c) => c.source === "garmoth") && (
          <button type="button" className="btn" onClick={async () => { const e = await syncAll(true); if (!e.length) notify("Garmoth synced", "Characters are up to date.", { kind: "system", push: false, sound: false }); }}>
            <RefreshCw size={14} />Sync from Garmoth
          </button>
        )}
      </PageHeader>
      {g.error && <div className="mb-3"><ErrorBox error={g.error} onRetry={g.reload} /></div>}

      <div className="grid min-h-0 flex-1 grid-cols-[380px_minmax(0,1fr)_290px] gap-4 @max-[1250px]:grid-cols-[350px_minmax(0,1fr)_260px] @max-[1100px]:grid-cols-[minmax(0,390px)_minmax(0,1fr)] @max-[740px]:grid-cols-1">
        {/* LEFT: gear ring */}
        <section className="card flex min-h-0 flex-col overflow-auto">
          {!char || !preset ? <Empty title="No preset" /> : (
            <>
              {/* Garmoth-style build header: class badge, build name with rename pencil, tools */}
              <div className="flex items-center gap-2 px-3 pt-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-elevated p-1.5"><RemoteImg src={cls ? classIcon(cls.paId) : null} className="h-full w-full invert" /></div>
                <BuildName char={char} idx={idx} preset={preset} />
                <div className="ml-auto flex items-center"><GearActions char={char} idx={idx} preset={preset} /></div>
              </div>
              <div className="px-3 pt-2">
                <FitWheel>{(w) => (
                  <GearWheel gear={preset.gear} size={w} selected={editSlot} onSlotClick={(s) => setEditSlot(s as SlotKey)} classPaId={cls?.paId ?? null}
                    crystals={crystals} crystalLabel={crystalPreset?.name ?? (preset.crystalBuildId ? `Preset #${preset.crystalBuildId}` : "Crystals")}
                    serverBuff={st.serverBuff ?? { sun: false, moon: false }}
                    onServerBuff={(k) => { const sb = st.serverBuff ?? { sun: false, moon: false }; st.set({ serverBuff: { ...sb, [k]: !sb[k] } }); }} />
                )}</FitWheel>
              </div>
              <ScoreStrip score={stats?.score ?? preset.score} base={preset.score} />
              {!g.db && g.loading && <div className="mt-2 text-center text-[11.5px] text-ink-3">Loading Garmoth item data…</div>}
              <Presets char={char} idx={idx} />
            </>
          )}
        </section>

        {/* CENTER: stats */}
        <div className="@container min-h-0 overflow-auto pr-1">
          {char && preset && <StatBreakdown char={char} preset={preset} />}
        </div>

        {/* RIGHT: characters, presets, buffs */}
        <div className="flex min-h-0 flex-col gap-4 overflow-auto pr-1 @max-[1100px]:col-span-2 @max-[1100px]:grid @max-[1100px]:grid-cols-2 @max-[1100px]:items-start @max-[740px]:col-span-1 @max-[740px]:grid-cols-1">
          <Characters />
          {char && preset && <CrystalPanel char={char} idx={idx} preset={preset} />}
          <Buffs />
        </div>
      </div>

      {editSlot && char && preset && (
        <SlotEditor slot={editSlot} piece={preset.gear[editSlot]} classId={char.classId}
          onChange={(p) => st.setPiece(char.key, idx, editSlot, p)} onClose={() => setEditSlot(null)} />
      )}
    </div>
  );
}

/** Gives the gear ring the card's inner width (max 396, Garmoth's own maximum). */
function FitWheel({ children }: { children: (w: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.min(396, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="w-full">{w > 0 && children(w)}</div>;
}

// ------------------------------------------------------------------ gear actions
interface ShareBuild { format: "bdc-build"; v: 1; name: string; classId: number; spec: Spec; level: number; preset: { name: string; score: Score; gear: Gear } }

function GearActions({ char, idx, preset }: { char: Character; idx: number; preset: Preset }) {
  const st = useCharacter();
  const [importOpen, setImportOpen] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const share = async () => {
    const b: ShareBuild = { format: "bdc-build", v: 1, name: char.name, classId: char.classId, spec: char.spec, level: char.level, preset: { name: preset.name, score: preset.score, gear: preset.gear } };
    const ok = await copyText(JSON.stringify(b));
    notify(ok ? "Build copied" : "Copy failed", ok ? `${preset.name} is on the clipboard as JSON.` : "The clipboard is not available.", { kind: "system", push: false, sound: false });
  };
  const doImport = () => {
    try {
      const b = JSON.parse(text) as ShareBuild;
      if (b.format !== "bdc-build" || !b.preset?.gear) throw new Error("Not a Black Desert Companion build (use Share Build to make one).");
      const gear: Gear = {};
      for (const s of SLOTS) {
        const p = b.preset.gear[s.key];
        if (p && Number(p.id)) gear[s.key] = { id: Number(p.id), enh: Number(p.enh) || 0, cap: Number(p.cap) || 0, sockets: (p.sockets ?? []).map(Number) };
      }
      st.addPreset(char.key, `${b.preset.name || "Imported"} (import)`);
      const n = useCharacter.getState().characters.find((c) => c.key === char.key)!.presets.length - 1;
      st.updatePreset(char.key, n, { gear, baseGear: structuredClone(gear), score: { ...b.preset.score } });
      setImportOpen(false);
      setText("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <>
      <button type="button" className="btn-ghost h-7 px-1.5" title="Clear gear" onClick={() => st.updatePreset(char.key, idx, { gear: {} })}><Eraser size={14} /></button>
      <button type="button" className="btn-ghost h-7 px-1.5" title="Share build (copy JSON)" onClick={share}><Copy size={14} /></button>
      <button type="button" className="btn-ghost h-7 px-1.5" title="Import JSON" onClick={() => { setErr(null); setImportOpen(true); }}><Download size={14} /></button>
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import build JSON"
        footer={<><button type="button" className="btn" onClick={() => setImportOpen(false)}>Cancel</button><button type="button" className="btn-gold" onClick={doImport} disabled={!text.trim()}>Import as new preset</button></>}>
        <textarea className="field h-48 w-full py-2 font-mono text-[11.5px]" value={text} onChange={(e) => setText(e.target.value)} placeholder='Paste a build copied with "Share Build"…' />
        {err && <div className="mt-2"><ErrorBox error={err} /></div>}
      </Modal>
    </>
  );
}

/** Garmoth's AP / AAP / DP / SCORE strip under the ring, with the change caused by edits and buffs as a superscript. */
function ScoreStrip({ score, base }: { score: Score; base: Score }) {
  const cell = (label: string, k: string, hi?: boolean) => {
    const d = Math.round((score[k] ?? 0) - (base[k] ?? 0));
    return (
      <div className="flex-1 text-center">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{label}</div>
        <div className={cx("num inline-block text-[24px] font-bold leading-tight", hi ? "rounded bg-[#f56565] px-1 text-white" : "text-ink")}>
          {int(score[k])}
          {d !== 0 && <sup className={cx("ml-0.5 text-[11px]", hi ? "text-white" : d > 0 ? "text-[#f56565]" : "text-info")}>{d > 0 ? `+${d}` : d}</sup>}
        </div>
      </div>
    );
  };
  return (
    <div className="mx-3 mt-1 flex border-y border-line py-2">
      {cell("AP", "ap")}{cell("AAP", "aap")}{cell("DP", "dp")}{cell("Score", "score", true)}
    </div>
  );
}

/** Build title with Garmoth's pencil rename. */
function BuildName({ char, idx, preset }: { char: Character; idx: number; preset: Preset }) {
  const st = useCharacter();
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(preset.name);
  if (edit) {
    return (
      <input autoFocus className="field h-8 min-w-0 flex-1 text-[15px] font-bold" value={name} onChange={(e) => setName(e.target.value)}
        onBlur={() => { st.updatePreset(char.key, idx, { name: name.trim() || preset.name }); setEdit(false); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEdit(false); }} />
    );
  }
  return (
    <button type="button" className="flex min-w-0 items-center gap-1.5 text-left" title="Rename build" onClick={() => { setName(preset.name); setEdit(true); }}>
      <span className="truncate text-[17px] font-bold text-ink">{preset.name}</span>
      <Pencil size={14} className="shrink-0 text-ink-2" />
    </button>
  );
}

// ------------------------------------------------------------------ stats
function StatBreakdown({ char, preset }: { char: Character; preset: Preset }) {
  const { stats } = useCharView();
  const g = useGarmoth();
  const worth = useGearWorth(char.key);
  const [editing, setEditing] = useState(false);
  if (!stats) return g.loading || !g.db ? <Card><Loading label="Loading Garmoth item data…" /></Card> : null;
  const sc = stats.score;
  const tot = stats.gearTotals;
  const fromScore = (k: string) => preset.score[k] !== undefined;
  const third = (label: string, scoreKey: string, gearKeys: string[]) => {
    const v = fromScore(scoreKey) ? sc[scoreKey] : gearKeys.reduce((a, k) => a + (tot[k] ?? 0), 0);
    return (
      <Card bodyClass="p-3" key={label}>
        <div className="text-[11.5px] text-ink-2">{label}</div>
        <div className="num title-display text-[24px] font-semibold leading-tight text-ink">{int(v)}</div>
        <div className="truncate text-[11px] text-ink-3" title={fromScore(scoreKey) ? undefined : "Garmoth's score for this build has no value; showing the sum from gear, stones and buffs (no class base, addons or crystals)."}>
          {fromScore(scoreKey) ? "Garmoth total" : "gear + stones + buffs only"}
        </div>
      </Card>
    );
  };
  const buffAp = (stats.buffStats.ap ?? 0) + (stats.buffStats.hap ?? 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 @max-[500px]:grid-cols-2">
        <BracketCard label="AP" value={sc.ap ?? 0} table={BRACKETS.ap} unit="AP" extra={buffAp ? `+${int(buffAp)} hidden AP from buffs` : undefined} />
        <BracketCard label="Awakening AP" value={sc.aap ?? 0} table={BRACKETS.ap} unit="AP" extra={buffAp ? `+${int(buffAp)} hidden AP from buffs` : undefined} />
        <DpCard value={sc.dp ?? 0} />
      </div>
      <div className="grid grid-cols-3 gap-3 @max-[500px]:grid-cols-2">
        {third("Accuracy", "acc", ["acc"])}
        {third("Evasion", "meev", ["ev", "hev"])}
        {third("Damage Reduction", "mldr", ["dr", "hdr"])}
      </div>
      {sc.totalap !== undefined && (
        <Card title="Garmoth totals" bodyClass="p-3">
          <div className="grid grid-cols-4 gap-3 @max-[500px]:grid-cols-2">
            {[["Total AP", "totalap"], ["Monster AP", "monsterap"], ["Human AP", "humanap"], ["Adventurer AP", "adventureap"]].map(([l, k]) => (
              <div key={k}><div className="text-[11.5px] text-ink-2">{l}</div><div className="num text-[18px] font-semibold">{sc[k] !== undefined ? int(sc[k]) : "–"}</div></div>
            ))}
          </div>
        </Card>
      )}
      <Card title="Sub-stats" actions={<span className="text-[11px] text-ink-3">gear, stones & buffs</span>} bodyClass="p-3">
        <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[12.5px] @max-[600px]:grid-cols-1">
          {SUB_STATS.filter((s) => tot[s.key]).map((s) => (
            <div key={s.key} className="flex justify-between gap-2 border-b border-line/40 py-1">
              <span className="truncate text-ink-2">{STAT_LABEL(s.key)}</span>
              <span className="num shrink-0 whitespace-nowrap font-medium text-ink">
                {int(tot[s.key])}{s.suffix ?? ""}
                {stats.buffStats[s.key] ? <span className="ml-1 text-[11px] text-good">(+{int(stats.buffStats[s.key])})</span> : null}
              </span>
            </div>
          ))}
        </div>
        {!SUB_STATS.some((s) => tot[s.key]) && <div className="text-ink-3">No gear equipped.</div>}
      </Card>
      <div className="grid grid-cols-2 gap-3 @max-[500px]:grid-cols-1">
        <Card bodyClass="p-3">
          <div className="text-[11.5px] text-ink-2" title={worth.source === "garmoth" ? "Garmoth Gear Planner valuation: each piece at the cheapest of its market price, enhancing it from the level below (failstacks, materials, crons, repairs, lost items) or crafting it, plus caphras, crystals, lightstones and reforge stones" : undefined}>
            Gear worth {worth.source === "garmoth" ? "(Garmoth valuation)" : "(Central Market)"}
          </div>
          <div className="num title-display text-[24px] font-semibold text-gold-hi">{worth.loading ? "…" : silver(worth.total)}</div>
          {worth.detail ? (
            <div className="text-[11px] text-ink-3">
              gear {silver(worth.detail.gear)}{worth.detail.caphras > 0 && ` · caphras ${silver(worth.detail.caphras)}`}{worth.detail.crystals > 0 && ` · crystals ${silver(worth.detail.crystals)}`}
              {worth.detail.lightstones > 0 && ` · lightstones ${silver(worth.detail.lightstones)}`}{worth.detail.reforge > 0 && ` · reforge ${silver(worth.detail.reforge)}`}
              {worth.unpriced > 0 && ` · ${worth.unpriced} piece${worth.unpriced === 1 ? "" : "s"} without a value`}
            </div>
          ) : <div className="text-[11px] text-ink-3">{worth.priced} priced · {worth.unpriced} not on the market at that level</div>}
        </Card>
        <Card bodyClass="p-3">
          <div className="flex items-center text-[11.5px] text-ink-2">Stats source
            <button type="button" className="btn-ghost ml-auto h-6 px-1.5 text-[11.5px]" onClick={() => setEditing(true)}><Pencil size={12} />Edit stats</button>
          </div>
          <div className="mt-1 text-[12px] text-ink">{char.source === "garmoth" ? "Garmoth score of this build" : "Entered by hand"}</div>
          <div className="text-[11px] text-ink-3">Slot edits move AP/DP by the exact item difference (Garmoth item table); set bonuses & caphras aren't recalculated.</div>
        </Card>
      </div>
      <SourceNote stale={g.db?.stale}>Items, stones & buffs: api.garmoth.com{g.db ? ` · ${ago(g.db.fetchedAt)}` : ""} · brackets: garmoth.com/brackets</SourceNote>
      {editing && <ScoreEditor char={char} preset={preset} onClose={() => setEditing(false)} />}
    </div>
  );
}

function BracketCard({ label, value, table, unit, extra }: { label: string; value: number; table: Bracket[]; unit: string; extra?: string }) {
  const b = bracketOf(table, Math.floor(value));
  return (
    <Card hero bodyClass="p-3">
      <div className="text-[11.5px] text-ink-2">{label}</div>
      <div className="num title-display text-[30px] font-semibold leading-tight text-gold-hi">{int(value)}</div>
      <div className="mt-1 text-[11px] text-ink-2">Bracket bonus <b className="text-ink">+{b.current?.bonus ?? 0}</b></div>
      <Bar value={b.progress} max={1} className="mt-1" />
      <div className="mt-1 text-[11px] text-ink-3">{b.next ? <><b className="text-ink-2">{b.toNext}</b> {unit} to next (+{b.next.bonus})</> : "max bracket"}</div>
      {extra && <div className="mt-1 truncate text-[11px] text-good">{extra}</div>}
    </Card>
  );
}

function DpCard({ value }: { value: number }) {
  const pct = bracketOf(BRACKETS.dp, Math.floor(value));
  const dr = bracketOf(BRACKETS.dr, Math.floor(value));
  return (
    <Card hero bodyClass="p-3">
      <div className="text-[11.5px] text-ink-2">DP</div>
      <div className="num title-display text-[30px] font-semibold leading-tight text-gold-hi">{int(value)}</div>
      <div className="mt-1 truncate text-[11px] text-ink-2" title="DP brackets from garmoth.com/brackets: % damage reduction and flat damage reduction">
        Bracket <b className="text-ink">{pct.current ? `${pct.current.bonus}%` : "0%"}</b> · <b className="text-ink">+{dr.current?.bonus ?? 0}</b> DR
      </div>
      <Bar value={dr.progress} max={1} className="mt-1" />
      <div className="mt-1 text-[11px] text-ink-3">{dr.next ? <><b className="text-ink-2">{dr.toNext}</b> DP to next (+{dr.next.bonus} DR)</> : "max bracket"}</div>
    </Card>
  );
}

function ScoreEditor({ char, preset, onClose }: { char: Character; preset: Preset; onClose: () => void }) {
  const st = useCharacter();
  const idx = char.presets.indexOf(preset);
  const keys: [string, string][] = [["ap", "AP"], ["aap", "Awakening AP"], ["dp", "DP"], ["acc", "Accuracy"], ["meev", "Evasion"], ["mldr", "Damage Reduction"]];
  const [v, setV] = useState<Score>({ ...preset.score });
  const save = () => {
    const s: Score = { ...v };
    for (const [k] of keys) if (!s[k] && !["ap", "aap", "dp"].includes(k)) delete s[k];
    s.score = Math.round(((s.ap ?? 0) + (s.aap ?? 0)) / 2 + (s.dp ?? 0));
    st.setScore(char.key, idx, s, activeCrystals(preset, st.crystalBuilds)); // the typed score includes the crystals in use
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={`Stats · ${preset.name}`}
      footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn-gold" onClick={save}>Save</button></>}>
      <p className="mb-3 text-[12.5px] text-ink-2">Enter the values from your in-game character window. They become the baseline for this preset's current gear; later slot edits are added on top.</p>
      <div className="grid grid-cols-2 gap-3">
        {keys.map(([k, l]) => (
          <label key={k} className="text-[12px] text-ink-2">{l}
            <NumberField className="mt-1 w-full" value={v[k] ?? 0} onChange={(x) => setV({ ...v, [k]: Math.max(0, Math.round(x)) })} />
          </label>
        ))}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ characters
function AddCharacter({ big }: { big?: boolean }) {
  const st = useCharacter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const add = async () => {
    const slug = slugFrom(text);
    if (!slug) { setErr("Paste a link like https://garmoth.com/character/AbCdEf1234"); return; }
    setBusy(true); setErr(null);
    try {
      const r = await fetchCharacter(slug);
      applyImport(r);
      st.set({ viewKey: r.char.key });
      setText("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      {big && <p className="text-[12.5px] text-ink-2">Paste the share link of a <b>public</b> Garmoth character (Gear Builder → Share). Every build becomes a preset, and it re-syncs on launch. No login needed.</p>}
      <div className="flex gap-2">
        <input className="field min-w-0 flex-1" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="garmoth.com/character/…" />
        <button type="button" className="btn-gold shrink-0" onClick={add} disabled={busy || !text.trim()}><Link2 size={14} />{busy ? "…" : "Import"}</button>
      </div>
      {err && <ErrorBox error={err} />}
      <button type="button" className={cx("btn", big ? "w-full" : "h-7 w-full text-[12px]")} onClick={() => st.addManual()}><UserPlus size={14} />Add a character by hand</button>
    </div>
  );
}

function Characters() {
  const st = useCharacter();
  const [edit, setEdit] = useState<string | null>(null);
  return (
    <Card title="Characters" className="shrink-0" bodyClass="p-3 space-y-2">
      {st.characters.map((c) => {
        const cls = classByGid(c.classId);
        const on = (st.viewKey ?? st.mainKey) === c.key;
        return (
          <div key={c.key} className={cx("group flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5", on ? "border-gold/70 bg-gold-tint" : "border-line hover:border-gold/40")}
            onClick={() => st.set({ viewKey: c.key })}>
            <div className="size-8 shrink-0 rounded-full bg-elevated p-1.5"><RemoteImg src={cls ? classIcon(cls.paId) : null} className="h-full w-full invert" /></div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold">{c.name || cls?.name}</div>
              <div className="truncate text-[11px] text-ink-3">Lv {c.level || "?"} {cls?.name} · {c.presets.length} preset{c.presets.length === 1 ? "" : "s"}{c.source === "garmoth" ? " · Garmoth" : ""}</div>
            </div>
            <button type="button" title={st.mainKey === c.key ? "Main character" : "Make main"} className={cx("btn-ghost h-7 px-1", st.mainKey === c.key ? "text-gold-hi" : "opacity-0 group-hover:opacity-100")}
              onClick={(e) => { e.stopPropagation(); st.set({ mainKey: c.key }); }}><Star size={14} fill={st.mainKey === c.key ? "currentColor" : "none"} /></button>
            <button type="button" title="Edit" className="btn-ghost h-7 px-1 opacity-0 group-hover:opacity-100" onClick={(e) => { e.stopPropagation(); setEdit(c.key); }}><Pencil size={13} /></button>
          </div>
        );
      })}
      <AddCharacter />
      {edit && <CharEditor charKey={edit} onClose={() => setEdit(null)} />}
    </Card>
  );
}

function CharEditor({ charKey, onClose }: { charKey: string; onClose: () => void }) {
  const st = useCharacter();
  const c = st.characters.find((x) => x.key === charKey);
  if (!c) return null;
  const garmoth = c.source === "garmoth";
  return (
    <Modal open onClose={onClose} title={c.name || "Character"}
      footer={<><button type="button" className="btn mr-auto hover:text-bad" onClick={() => { st.remove(c.key); onClose(); }}><Trash2 size={14} />Remove</button><button type="button" className="btn-gold" onClick={onClose}>Done</button></>}>
      {garmoth && <p className="mb-3 text-[12.5px] text-ink-2">Name, class and level come from Garmoth ({c.slug}) and are refreshed on sync.</p>}
      <div className="grid grid-cols-2 gap-3">
        <label className="text-[12px] text-ink-2">Name<input className="field mt-1 w-full" value={c.name} disabled={garmoth} onChange={(e) => st.update(c.key, { name: e.target.value })} /></label>
        <label className="text-[12px] text-ink-2">Level<NumberField className="mt-1 w-full" value={c.level} onChange={(v) => !garmoth && st.update(c.key, { level: Math.max(1, Math.round(v)) })} /></label>
        <label className="text-[12px] text-ink-2">Class
          <Select className="mt-1 w-full" value={String(c.classId)} onChange={(v) => !garmoth && st.update(c.key, { classId: Number(v) })}
            options={[...CLASSES].sort((a, b) => a.name.localeCompare(b.name)).map((x) => ({ id: String(x.gid), label: x.name }))} />
        </label>
        <label className="text-[12px] text-ink-2">Spec
          <Select<Spec> className="mt-1 w-full" value={c.spec} onChange={(v) => !garmoth && st.update(c.key, { spec: v })}
            options={[{ id: "succ", label: "Succession" }, { id: "awak", label: "Awakening" }, { id: "asc", label: "Ascension" }]} />
        </label>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ builds (Garmoth's list under the ring)
function Presets({ char, idx }: { char: Character; idx: number }) {
  const st = useCharacter();
  const db = useGarmothData((s) => s.db);
  const [rename, setRename] = useState<number | null>(null);
  const [name, setName] = useState("");
  return (
    <div className="px-3 pb-3 pt-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-[15px] font-bold text-ink">Builds</span><span className="text-[13px] text-ink-3">({char.presets.length})</span>
        <button type="button" className="btn ml-auto h-7 px-2 text-[12px]" title="Copy the selected build into a new one" onClick={() => st.addPreset(char.key, `Build #${char.presets.length + 1}`, idx)}><Plus size={13} />New</button>
      </div>
      <div className="space-y-1.5">
        {char.presets.map((p, i) => {
          const w = p.gear.main_weapon;
          const def = w ? db?.items.get(w.id) : undefined;
          const gs = p.score.score ?? Math.round(((p.score.ap ?? 0) + (p.score.aap ?? 0)) / 2 + (p.score.dp ?? 0));
          return (
            <div key={p.id} className={cx("group flex cursor-pointer items-center gap-2.5 rounded-md border px-2 py-1.5", i === idx ? "border-[#f56565] bg-[#f56565]/[.06]" : "border-line bg-frame/40 hover:border-[#86888c]")}
              onClick={() => st.setPreset(char.key, i)} onDoubleClick={() => { setRename(i); setName(p.name); }}>
              <div className="relative size-10 shrink-0 overflow-hidden rounded border bg-[rgba(19,21,22,.92)]" style={{ borderColor: RARITY[def?.rarity ?? 0] }}>
                {w && <RemoteImg src={garmothImg(def?.img) ?? itemIcon(w.id)} className="h-full w-full p-0.5" />}
                {w?.enh ? <span className="gw-enh" style={{ fontSize: 15 }}>{enhLabel(w.enh, def?.enh.length ?? 21)}</span> : null}
              </div>
              {rename === i ? (
                <input autoFocus className="field h-7 min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} onClick={(e) => e.stopPropagation()}
                  onBlur={() => { st.updatePreset(char.key, i, { name: name.trim() || p.name }); setRename(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRename(null); }} />
              ) : (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-bold">{p.name}</div>
                  <div className="num truncate text-[12px] text-ink-2">{int(p.score.ap)} <span className="text-[10px] text-ink-3">AP</span> {int(p.score.aap)} <span className="text-[10px] text-ink-3">AAP</span> {int(p.score.dp)} <span className="text-[10px] text-ink-3">DP</span></div>
                </div>
              )}
              <span className="num text-[17px] font-bold">{int(gs)} <span className="text-[10px] font-normal text-ink-3">GS</span></span>
              {char.presets.length > 1 && (
                <button type="button" title="Delete build" className="btn-ghost h-6 px-1 opacity-0 hover:text-bad group-hover:opacity-100"
                  onClick={(e) => { e.stopPropagation(); st.removePreset(char.key, i); }}><Trash2 size={12} /></button>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 text-[11px] text-ink-3">Double-click a build to rename it.</div>
    </div>
  );
}

// ------------------------------------------------------------------ buffs
const BUFF_TYPES: Record<string, string> = {
  cronmeal: "Cron meals", food: "Food", draught: "Draughts", perfume: "Perfumes", offensive: "Offensive elixirs", defensive: "Defensive elixirs",
  villa: "Villa", church: "Church", furniture: "Furniture", feast: "Feasts", enhancer: "Enhancers", functional: "Functional", pet: "Pets", other: "Other",
};
function Buffs() {
  const st = useCharacter();
  const { db, buffs } = useGarmoth();
  const { vellEquipped } = useCharView();
  const [adding, setAdding] = useState("");
  const options = useMemo(() => [...(buffs?.values() ?? [])].filter((b) => !st.buffPills.includes(b.id))
    .sort((a, b) => a.name.localeCompare(b.name)), [buffs, st.buffPills]);
  const toggle = (id: number) => st.setBuffs(st.buffs.includes(id) ? st.buffs.filter((x) => x !== id) : [...st.buffs, id]);
  const vell = db?.items.get(VELLS_HEART);
  const vellOn = st.vellOn;
  const setSt = st.set;
  useEffect(() => { if (vellEquipped && vellOn) setSt({ vellOn: false }); }, [vellEquipped, vellOn, setSt]);
  const tip = (stats: Record<string, number>) => Object.entries(stats).map(([k, v]) => `${STAT_LABEL(k)} ${v > 0 ? "+" : ""}${v}`).join("\n");
  return (
    <Card title="Buffs" className="shrink-0" actions={(st.buffs.length > 0 || st.vellOn) && <button type="button" className="btn-ghost h-6 px-1.5 text-[11.5px]" onClick={() => { st.setBuffs([]); st.set({ vellOn: false }); }}>Clear</button>} bodyClass="p-3">
      {!buffs ? <Loading label="Loading buffs…" /> : (
        <>
          <div className="mb-2.5">
            <PresetBar label="Consumable preset" value={st.buffPresetId ?? "free"} extra={[{ id: "free", label: "No preset (free choice)" }]}
              items={st.buffPresets.map((b) => ({ ...b, dirty: isDirty(b, buffBody) }))}
              onSelect={(id) => st.selectBuffPreset(id === "free" ? null : id)}
              onNew={() => st.addBuffPreset(`Consumables ${st.buffPresets.length + 1}`)}
              onRename={(id, name) => st.updateBuffPreset(id, { name })}
              onDelete={removeBuffPreset} onSave={saveBuffPreset} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {st.buffPills.map((id) => {
              const b = buffs.get(id);
              if (!b) return null;
              const on = st.buffs.includes(id);
              return (
                <button key={id} type="button" title={`${b.name}\n${tip(b.stats)}\n(right-click to remove)`} onClick={() => toggle(id)}
                  onContextMenu={(e) => { e.preventDefault(); st.set({ buffPills: st.buffPills.filter((x) => x !== id) }); st.setBuffs(st.buffs.filter((x) => x !== id)); }}
                  className={cx("pill h-8 max-w-full pl-1", on && "pill-on")}>
                  <span className="size-6 shrink-0 overflow-hidden rounded"><RemoteImg src={garmothImg(b.img)} className="h-full w-full" /></span>
                  <span className="truncate">{shortName(b.name)}</span>
                </button>
              );
            })}
            {vell && (
              <button type="button" disabled={vellEquipped} title={vellEquipped ? "A Vell's Heart is already equipped in the alchemy stone slot" : `${vell.name}\n${tip(vell.enh[0] ?? {})}`}
                onClick={() => st.set({ vellOn: !st.vellOn })} className={cx("pill h-8 pl-1 disabled:opacity-40", st.vellOn && "pill-on")}>
                <span className="size-6 shrink-0 overflow-hidden rounded"><RemoteImg src={garmothImg(vell.img)} className="h-full w-full" /></span>Vell's Heart
              </button>
            )}
          </div>
          <select className="field mt-2.5 h-8 w-full text-[12.5px]" value={adding}
            onChange={(e) => { const id = Number(e.target.value); if (id) { st.set({ buffPills: [...st.buffPills, id] }); st.setBuffs([...st.buffs, id]); } setAdding(""); }}>
            <option value="">+ Add a buff…</option>
            {Object.entries(BUFF_TYPES).map(([t, label]) => {
              const list = options.filter((b) => b.type === t);
              return list.length ? <optgroup key={t} label={label}>{list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup> : null;
            })}
          </select>
          <div className="mt-1.5 text-[11px] text-ink-3">Buff stats come from Garmoth's consumable table and are added live.</div>
        </>
      )}
    </Card>
  );
}
const shortName = (n: string) => {
  const church = n.match(/^\[(Bravery|Blessing|Progression)\]$/);
  if (church) return `Church: ${church[1]}`;
  return n.replace(/^\[Villa\]\s*/, "Villa: ").replace(/\s*\((\d+) min\)$/, " $1m");
};