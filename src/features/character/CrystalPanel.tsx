import { useMemo, useState } from "react";
import { Card, Empty, Modal, RemoteImg, SearchInput, cx } from "@/components/ui";
import { useCharacter } from "./store";
import { useGarmothData } from "./useGarmoth";
import { useCharView } from "./derived";
import { garmothImg } from "./garmoth";
import { RARITY } from "./GearWheel";
import { STAT_LABEL } from "./statLabels";
import { PresetBar } from "./PresetBar";
import { removeCrystalPreset, saveCrystalPreset } from "./sync";
import {
  canPlace, crystalBody, crystalOptions, crystalStats, CRYSTAL_GRID, CRYSTAL_RULES, isDirty, KHARAZAD_SLOTS, overLimit,
  type Character, type Preset, type SocketDef,
} from "./logic";

const groupName = (g: string) => g.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const statText = (s: Record<string, number> | undefined) =>
  Object.entries(s && !Array.isArray(s) ? s : {}).map(([k, v]) => `${STAT_LABEL(k)} ${v > 0 ? "+" : ""}${v}`).join(", ");

/** Crystal preset of the shown build: pick / create / edit it slot by slot with Garmoth's rules, save it to Garmoth. */
export function CrystalPanel({ char, idx, preset }: { char: Character; idx: number; preset: Preset }) {
  const st = useCharacter();
  const db = useGarmothData((s) => s.db);
  const { crystals, crystalPreset } = useCharView();
  const [slot, setSlot] = useState<number | null>(null);
  const cp = crystalPreset;
  const editable = !!cp && !cp.readOnly;
  const imported = preset.crystalPreset === undefined && !cp && Object.keys(crystals).length > 0;
  const value = cp?.id ?? (imported ? "imported" : "none");
  const link = (id: string | null) => st.updatePreset(char.key, idx, { crystalPreset: id });
  const newFrom = (name: string) => link(st.addCrystalBuild(name, crystals));
  const over = db ? overLimit(crystals, db.sockets) : [];
  const totals = db ? crystalStats(crystals, db) : {};

  const cell = (s: number | null, i: number) => {
    if (s === null) return <div key={i} />;
    const c = crystals[String(s)] ? db?.sockets.get(crystals[String(s)]) : undefined;
    return (
      <button key={i} type="button" disabled={!editable}
        title={`${s >= 30 ? "Kharazad slot" : s === 15 ? "Ancient Spirit slot" : `Slot ${s}`}: ${c ? `${c.name}\n${statText(c.stats)}` : "empty"}${editable ? "" : "\n(make or pick a preset to edit)"}`}
        aria-label={`Crystal slot ${s}${c ? `: ${c.name}` : ", empty"}`}
        onClick={() => setSlot(s)}
        className={cx("relative aspect-square w-full overflow-hidden rounded border bg-[rgba(19,21,22,.92)]", editable && "hover:border-gold", s === 15 && "rounded-full")}
        style={{ borderColor: c ? RARITY[c.rarity] ?? "#5e6165" : "#3a3d42" }}>
        {c && <RemoteImg src={garmothImg(c.img)} className="h-full w-full p-0.5" />}
      </button>
    );
  };

  return (
    <Card title="Crystals" className="shrink-0" bodyClass="p-3 space-y-2.5">
      <PresetBar label="Crystal preset" value={value}
        extra={[{ id: "none", label: "No crystals" }, ...(imported ? [{ id: "imported", label: "As imported from Garmoth" }] : [])]}
        items={st.crystalBuilds.map((b) => ({ ...b, dirty: isDirty(b, crystalBody) }))}
        onSelect={(id) => (id === "none" ? link(null) : id === "imported" ? st.updatePreset(char.key, idx, { crystalPreset: undefined }) : link(id))}
        onNew={() => newFrom(`Crystals ${st.crystalBuilds.length + 1}`)}
        onCopy={cp ? () => newFrom(`${cp.name} (copy)`) : undefined}
        onRename={(id, name) => st.updateCrystalBuild(id, { name })}
        onDelete={removeCrystalPreset} onSave={saveCrystalPreset} />
      {!db ? <div className="text-[12px] text-ink-3">Loading crystals…</div> : (
        <>
          <div className="mx-auto grid max-w-[230px] grid-cols-5 gap-1.5">{CRYSTAL_GRID.map(cell)}</div>
          <div className="mx-auto grid max-w-[230px] grid-cols-6 gap-1.5" title="Kharazad crystal slots">{KHARAZAD_SLOTS.map((s, i) => cell(s, 100 + i))}</div>
          {!editable && (
            <div className="text-[11.5px] text-ink-3">
              {cp?.readOnly ? "This preset is shared by another Garmoth user. Copy it to edit." : "Pick a preset or press + to make one from what is shown, then click a slot to change it."}
            </div>
          )}
          {over.map((o) => <div key={o.group} className="text-[11.5px] text-warn">{o.count} {groupName(o.group)} crystals: Garmoth allows {o.max}.</div>)}
          {Object.keys(totals).length > 0 && <div className="text-[11.5px] text-ink-2" title="Stats of these crystals (part of the score above)">{statText(totals)}</div>}
        </>
      )}
      {slot !== null && cp && db && (
        <CrystalPicker slot={slot} crystals={cp.crystals} sockets={db.sockets} onClose={() => setSlot(null)}
          onPick={(id) => { st.setCrystal(cp.id, slot, id); setSlot(null); }} />
      )}
    </Card>
  );
}

function CrystalPicker({ slot, crystals, sockets, onPick, onClose }: {
  slot: number; crystals: Record<string, number>; sockets: Map<number, SocketDef>; onPick: (id: number | null) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const current = crystals[String(slot)] ?? 0;
  const counts = useMemo(() => {
    const n = new Map<string, number>();
    for (const id of Object.values(crystals)) { const g = sockets.get(id)?.group; if (g) n.set(g, (n.get(g) ?? 0) + 1); }
    return n;
  }, [crystals, sockets]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return crystalOptions(slot, sockets)
      .filter((c) => !t || c.name.toLowerCase().includes(t) || statText(c.stats).toLowerCase().includes(t) || (c.group ?? "").includes(t))
      .sort((a, b) => (a.group ?? "").localeCompare(b.group ?? "") || (a.sorting ?? 0) - (b.sorting ?? 0) || a.name.localeCompare(b.name));
  }, [q, slot, sockets]);
  const title = slot >= 30 ? "Kharazad slot" : slot === 15 ? "Ancient Spirit slot" : `Crystal slot ${slot}`;
  return (
    <Modal open onClose={onClose} title={title} width="max-w-xl"
      footer={<>
        {current ? <button type="button" className="btn mr-auto" onClick={() => onPick(null)}>Remove crystal</button> : null}
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </>}>
      <SearchInput value={q} onChange={setQ} placeholder="Search crystal or stat…" autoFocus />
      <div className="mt-2 max-h-[52vh] space-y-0.5 overflow-auto pr-1">
        {!list.length ? <Empty title="No crystal matches" /> : list.map((c) => {
          const g = c.group ?? "";
          const max = CRYSTAL_RULES.limits[g] ?? 999;
          const ok = c.id === current || canPlace(crystals, slot, c.id, sockets);
          return (
            <button key={c.id} type="button" disabled={!ok} onClick={() => onPick(c.id)}
              title={ok ? undefined : `Garmoth allows ${max} ${groupName(g)} crystal${max === 1 ? "" : "s"} per preset`}
              className={cx("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-40", c.id === current && "bg-gold-tint")}>
              <span className="size-8 shrink-0 overflow-hidden rounded border bg-[rgba(19,21,22,.92)]" style={{ borderColor: RARITY[c.rarity] ?? "#5e6165" }}>
                <RemoteImg src={garmothImg(c.img)} className="h-full w-full p-0.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">{c.name}</span>
                <span className="block truncate text-[11.5px] text-ink-3">{statText(c.stats) || "no stats in Garmoth's table"}</span>
              </span>
              {max < 999 && <span className="num shrink-0 text-[11px] text-ink-3">{groupName(g)} {counts.get(g) ?? 0}/{max}</span>}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
