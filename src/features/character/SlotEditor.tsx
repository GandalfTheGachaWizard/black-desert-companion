import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { Modal, RemoteImg, SearchInput, Stepper, cx } from "@/components/ui";
import { itemIconFallback } from "@/services/marketService";
import { useDebounced } from "@/lib/hooks";
import { garmothImg } from "./garmoth";
import { RARITY } from "./GearWheel";
import { useGarmothData } from "./useGarmoth";
import { enhLabel, enhLong, itemStats, NO_CAPHRAS, SLOT_BY_KEY, type GearPiece, type ItemDef, type SlotKey } from "./logic";
import { STAT_LABEL } from "./statLabels";

/** Swap item / enhancement / caphras / sockets of one slot (Garmoth item table; changes apply live). */
export function SlotEditor({ slot, piece, classId, onChange, onClose }: {
  slot: SlotKey; piece: GearPiece | undefined; classId: number; onChange: (p: GearPiece | null) => void; onClose: () => void;
}) {
  const db = useGarmothData((s) => s.db);
  const def = piece ? db?.items.get(piece.id) : undefined;
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 150);
  const [onlyClass, setOnlyClass] = useState(true);
  const type = SLOT_BY_KEY[slot].type;

  const options = useMemo(() => {
    if (!db) return [];
    const t = dq.trim().toLowerCase();
    const all = [...db.items.values()].filter((i) => i.type === type && i.enh.length && (!t || i.name.toLowerCase().includes(t)));
    const raw = all.filter((i) => !onlyClass || !i.classes || i.classes.includes(classId));
    // newest/best first like Garmoth's "Rarity" sort, then by name
    return raw.sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name)).slice(0, 80);
  }, [db, dq, type, onlyClass, classId]);

  const levels = def?.enh.length ?? 1;
  const set = (p: Partial<GearPiece>) => piece && onChange({ ...piece, ...p });
  const pick = (it: ItemDef) => onChange({ id: it.id, enh: Math.min(piece?.enh ?? 0, it.enh.length - 1), cap: 0, sockets: Array(it.sockets).fill(0) });
  const socketChoices = useMemo(() => {
    if (!db || !def?.sockets) return [];
    const light = slot === "artifact1" || slot === "artifact2";
    return [...db.sockets.values()].filter((s) => (light ? s.lightstone : s.type === 18)).sort((a, b) => a.name.localeCompare(b.name));
  }, [db, def, slot]);

  return (
    <Modal open onClose={onClose} width="max-w-3xl" title={`${SLOT_BY_KEY[slot].label}${def ? ` · ${def.name}` : ""}`}
      footer={<>
        {piece && <button type="button" className="btn mr-auto hover:text-bad" onClick={() => { onChange(null); onClose(); }}><Trash2 size={14} />Unequip</button>}
        <button type="button" className="btn-gold" onClick={onClose}>Done</button>
      </>}>
      <div className="grid grid-cols-[minmax(0,1fr)_280px] gap-5">
        {/* item list */}
        <div className="min-w-0">
          <div className="mb-2 flex items-center gap-2">
            <SearchInput value={q} onChange={setQ} placeholder={`Search ${SLOT_BY_KEY[slot].label.toLowerCase()}s…`} className="flex-1" autoFocus />
            {(type >= 5 && type <= 7) && (
              <label className="flex items-center gap-1.5 text-[12px] text-ink-2">
                <input type="checkbox" checked={onlyClass} onChange={(e) => setOnlyClass(e.target.checked)} />My class
              </label>
            )}
          </div>
          <div className="grid max-h-[46vh] grid-cols-1 gap-1 overflow-auto pr-1">
            {!db ? <div className="p-3 text-ink-3">Loading Garmoth items…</div> : !options.length ? <div className="p-3 text-ink-3">No item matches.</div> : options.map((it) => (
              <button key={it.id} type="button" onClick={() => pick(it)}
                className={cx("flex items-center gap-2.5 rounded-md border px-2 py-1.5 text-left hover:border-gold/50 hover:bg-elevated", piece?.id === it.id ? "border-gold/70 bg-gold-tint" : "border-transparent")}>
                <Icon def={it} size={34} />
                <span className="min-w-0 flex-1 truncate" style={{ color: RARITY[it.rarity]?.slice(0, 7) }}>{it.name}</span>
                <span className="num text-[11px] text-ink-3">{statLine(itemStats(it, Math.min(piece?.enh ?? 0, it.enh.length - 1)))}</span>
              </button>
            ))}
          </div>
        </div>

        {/* level / caphras / sockets */}
        <div className="space-y-4">
          {!def ? <div className="text-[12.5px] text-ink-3">Pick an item on the left.</div> : (
            <>
              <div className="flex items-center gap-3">
                <Icon def={def} size={48} label={enhLabel(piece!.enh, levels)} />
                <div className="min-w-0">
                  <div className="truncate font-semibold" style={{ color: RARITY[def.rarity]?.slice(0, 7) }}>{def.name}</div>
                  <div className="text-[11.5px] text-ink-3">{enhLong(piece!.enh, levels)}</div>
                </div>
              </div>
              {levels > 1 && (
                <div>
                  <div className="section-label mb-1.5">Enhancement level</div>
                  <div className="flex flex-wrap gap-1">
                    {Array.from({ length: levels }, (_, i) => (
                      <button key={i} type="button" onClick={() => set({ enh: i })} title={enhLong(i, levels)}
                        className={cx("h-7 min-w-7 rounded border-2 px-1 text-[12px] font-semibold", piece!.enh === i ? "border-[#f56565] bg-[#f56565]/20 text-white" : "border-[#5e6165] bg-[#202226] text-ink-2 hover:text-ink")}>
                        {i === 0 ? "0" : enhLabel(i, levels)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {!NO_CAPHRAS.has(slot) && (
                <div className="flex items-center gap-2">
                  <div className="section-label">Caphras level</div>
                  <Stepper className="ml-auto" value={piece!.cap} min={0} max={20} onChange={(v) => set({ cap: v })} />
                </div>
              )}
              {def.sockets > 0 && (
                <div>
                  <div className="section-label mb-1.5">{slot.startsWith("artifact") ? "Lightstones" : "Reforge stones"}</div>
                  <div className="space-y-1.5">
                    {Array.from({ length: def.sockets }, (_, i) => (
                      <select key={i} className="field w-full" value={piece!.sockets[i] ?? 0}
                        onChange={(e) => { const s = [...piece!.sockets]; while (s.length < def.sockets) s.push(0); s[i] = Number(e.target.value); set({ sockets: s }); }}>
                        <option value={0}>— empty —</option>
                        {socketChoices.map((s) => <option key={s.id} value={s.id}>{s.name} ({statLine(s.stats)})</option>)}
                      </select>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <div className="section-label mb-1.5">Stats at this level</div>
                <div className="space-y-0.5 text-[12px]">
                  {Object.entries(itemStats(def, piece!.enh)).filter(([k]) => k !== "apmin" && k !== "apmax").map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2"><span className="truncate text-ink-2">{STAT_LABEL(k)}</span><span className="num text-ink">{fmt(v)}</span></div>
                  ))}
                </div>
                {!NO_CAPHRAS.has(slot) && piece!.cap > 0 && <div className="mt-1.5 text-[11px] text-ink-3">Caphras bonuses are kept in the imported stats but not recalculated for edits.</div>}
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const statLine = (s: Record<string, number>) =>
  ["ap", "dp", "acc", "ev", "dr", "hap", "hp"].filter((k) => s[k]).map((k) => `${k.toUpperCase()} ${fmt(s[k])}`).join(" · ");

function Icon({ def, size, label }: { def: ItemDef; size: number; label?: string }) {
  const c = RARITY[def.rarity] ?? RARITY[0];
  return (
    <div className="relative shrink-0 overflow-hidden rounded border bg-[rgba(19,21,22,.92)]" style={{ width: size, height: size, borderColor: c }}>
      <RemoteImg src={garmothImg(def.img) ?? itemIconFallback(def.id)} className="h-full w-full" />
      {label && <span className="gw-enh" style={{ fontSize: size * 0.38 }}>{label}</span>}
    </div>
  );
}
