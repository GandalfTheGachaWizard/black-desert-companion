import { memo, type CSSProperties } from "react";
import { RemoteImg, cx } from "@/components/ui";
import { classIcon } from "@/services/garmoth/core";
import { itemIcon } from "@/services/marketService";
import { garmothImg, placeholderImg } from "./garmoth";
import { useGarmothData } from "./useGarmoth";
import { CRYSTAL_GRID, enhLabel, KHARAZAD_SLOTS, placeholderName, SLOT_BY_KEY, type SlotKey } from "./logic";

/**
 * The gear ring, a copy of Garmoth's Gear Builder `.equipment` block (geometry and styling from garmoth.com's CSS, in its
 * 355×410-unit space scaled into a 396-unit-wide box): 49u slots on a 340u ring, server-buff buttons at the top, outfit slots
 * inside the ring, the alchemy stone in the middle with the crystal mini-map under it, artifacts with their lightstones on the
 * sides, book and back slots in the bottom corners. Rarity-coloured frames with a diagonal tint, red-glow enhancement
 * numerals, socket dots top-left, caphras level bottom-left. Icons come from Garmoth's item table.
 */

type WheelPiece = { id?: number; itemId?: number; enh: number; cap?: number; sockets?: number[]; name?: string };
export type WheelGear = Partial<Record<string, WheelPiece>>;

// Garmoth rarity colours (.border-rarity-N)
export const RARITY: string[] = ["#5e6165cc", "#5e6165cc", "#48bb78", "#4299e1", "#ecc94b", "#f56565", "#9f7aea"];
RARITY[10] = "#9f7aea";
RARITY[11] = "#ed64a6";
const solid = (c: string) => c.slice(0, 7);

const W = 396, EW = 355, EH = 410;
const OX = (W - EW) / 2;

// [left, top] of each slot inside .equipment (right-anchored rules converted: left = 355 − right − 49)
const POS: Record<string, [number, number]> = {
  helmet: [92, 13], armor: [214, 13], earring1: [32, 51], ring1: [274, 51], earring2: [-6, 111], ring2: [312, 111],
  alchemy_stone: [153, 158], artifact1: [-17, 172], artifact2: [323, 172], shoes: [-6, 233], gloves: [312, 233],
  belt: [32, 293], necklace: [274, 293], main_weapon: [92, 331], sub_weapon: [214, 331], awakening_weapon: [152, 342],
  book: [-20, 350], back: [326, 350],
};
// outfit slots (45u): the armor outfit is editable; the others mirror it greyed out like Garmoth (outfit sets)
const OUTFITS: [string, number, number][] = [["outfit_helmet", 120, 96], ["outfit_armor", 190, 96], ["outfit_shoes", 72, 148], ["outfit_gloves", 238, 148]];
const STONES: [SlotKey, number][] = [["artifact1", 36], ["artifact2", 297]];

export const GearWheel = memo(function GearWheel({ gear, size, onSlotClick, compact, selected, classPaId, crystals, crystalLabel, serverBuff, onServerBuff }: {
  gear: WheelGear;
  size: number;
  onSlotClick?: (slot: string) => void;
  compact?: boolean;
  selected?: string | null;
  classPaId?: number | null;
  crystals?: Record<string, number> | null;
  crystalLabel?: string;
  serverBuff?: { sun: boolean; moon: boolean };
  onServerBuff?: (k: "sun" | "moon") => void;
}) {
  const db = useGarmothData((s) => s.db);
  const u = size / W;
  const px = (v: number) => `${v * u}px`;
  const box = (l: number, t: number, s: number): CSSProperties => ({ left: px(OX + l), top: px(t), width: px(s), height: px(s) });

  const pieceOf = (key: string) => {
    const p = gear[key];
    const id = p ? p.id ?? p.itemId ?? 0 : 0;
    return { p, id, def: id ? db?.items.get(id) : undefined };
  };

  const frame = (key: string, l: number, t: number, s: number, opts: { disabled?: boolean; ghostOf?: string } = {}) => {
    const { p, id, def } = pieceOf(opts.ghostOf ?? key);
    const sel = selected === key;
    const editable = !!onSlotClick && key in SLOT_BY_KEY && !opts.disabled;
    const label = SLOT_BY_KEY[key as SlotKey]?.label ?? key.replace(/_/g, " ");
    if (!id) {
      if (compact) return null;
      return (
        <button key={key} type="button" title={label} disabled={!editable} onClick={() => editable && onSlotClick!(key)}
          className={cx("absolute flex items-center justify-center overflow-hidden border border-dashed border-[#5e6165] bg-[rgba(19,21,22,.92)]",
            editable ? "cursor-pointer hover:border-[#86888c]" : "pointer-events-none", opts.disabled && "opacity-50 grayscale", sel && "gw-sel")}
          style={{ ...box(l, t, s), borderRadius: px(4) }}>
          <RemoteImg src={placeholderImg(placeholderName(key as SlotKey))} className="relative h-[90%] w-[90%] opacity-50" alt={key} fallback={null} />
        </button>
      );
    }
    const color = RARITY[def?.rarity ?? 0] ?? RARITY[0];
    const lab = !opts.ghostOf && p!.enh ? enhLabel(p!.enh, def?.enh.length ?? 21) : "";
    const sockets = opts.ghostOf ? [] : (p!.sockets ?? []).filter(Boolean);
    const name = def?.name ?? p?.name ?? `Item ${id}`;
    return (
      <button key={key} type="button" disabled={!editable} onClick={() => editable && onSlotClick!(key)}
        title={`${name}${lab ? ` ${lab}` : ""}${p?.cap ? ` · Caphras ${p.cap}` : ""}`}
        className={cx("absolute flex select-none items-center justify-center overflow-hidden border bg-[rgba(19,21,22,.92)]",
          editable ? "cursor-pointer hover:brightness-125" : opts.disabled ? "pointer-events-none opacity-50 grayscale" : "cursor-default", sel && "gw-sel")}
        style={{ ...box(l, t, s), borderRadius: px(4), borderColor: color }}>
        <span className="pointer-events-none absolute inset-0 opacity-30" style={{ background: `linear-gradient(to bottom right, ${solid(color)}, transparent 75%)` }} />
        <ItemImg id={id} img={def?.img} />
        {sockets.length > 0 && (
          <div className="absolute flex" style={{ top: px(3.5), left: px(3.5), gap: px(1.5) }}>
            {sockets.map((sid, i) => (
              <span key={i} className="rounded-full" style={{ width: px(4.5), height: px(4.5), background: solid(RARITY[db?.sockets.get(sid)?.rarity ?? 3] ?? "#4299e1"), boxShadow: "0 0 0 1px rgba(0,0,0,.65)" }} />
            ))}
          </div>
        )}
        {!compact && !!p?.cap && !opts.ghostOf && (
          <span className="absolute font-semibold text-white" style={{ bottom: 1, left: 2, fontSize: px(13), lineHeight: px(12), textShadow: "1px 1px 1px #000" }}>{p.cap}</span>
        )}
        {lab && <span className="gw-enh" style={{ fontSize: px(20) }}>{lab}</span>}
      </button>
    );
  };

  const hasCrystals = !!crystals && Object.values(crystals).some(Boolean);
  const dot = (slot: number | null, i: number) => {
    if (slot === null) return <div key={i} />;
    const cid = crystals?.[String(slot)] ?? 0;
    const c = cid ? db?.sockets.get(cid) : undefined;
    const col = c ? solid(RARITY[c.rarity] ?? "#5e6165") : null;
    return (
      <div key={i} title={c ? c.name : "Empty crystal slot"}
        style={{ width: px(12), height: px(12), borderRadius: px(2), borderWidth: px(1), borderStyle: "solid",
          borderColor: col ?? "#5e6165", background: col ? `${col}59` : "rgba(32,34,37,.8)" }} />
    );
  };

  return (
    <div className="relative mx-auto select-none" style={{ width: size, height: EH * u }}>
      <style>{GW_CSS}</style>
      {/* ring: 340u circle with Garmoth's faint inner disc */}
      <div className="pointer-events-none absolute rounded-full"
        style={{ left: px(OX + 7.5), top: px(16), width: px(340), height: px(340), border: "1px solid #393c42", background: "radial-gradient(circle, #ffffff06 0 55%, #0000 56%)" }} />
      {/* class emblem at Garmoth's 5 % (Garmoth's SVGs are drawn without fill → black; inverted to show as a light pattern) */}
      {classPaId !== undefined && classPaId !== null && (
        <div className="pointer-events-none absolute" style={{ left: px(OX + 177.5 - 110), top: px(79), width: px(220), height: px(220), opacity: 0.06 }}>
          <RemoteImg src={classIcon(classPaId)} alt="" className="h-full w-full invert" fallback={null} />
        </div>
      )}
      {/* server buffs (Garmoth: Sun +1 AP/AAP, Moon +1 DP) */}
      {!compact && serverBuff && (
        <div className="absolute z-10 flex flex-col" style={{ left: px(OX + 177.5 - 20), top: px(-4), gap: px(4) }}>
          {(["sun", "moon"] as const).map((k) => (
            <button key={k} type="button" onClick={() => onServerBuff?.(k)}
              title={k === "sun" ? "Blessing of the Sun (server buff): +1 AP / AAP" : "Blessing of the Moon (server buff): +1 DP. Sometimes not applied in game."}
              className="relative flex items-center justify-center rounded-md border border-[#393c42] bg-[#202226] hover:brightness-125" style={{ width: px(40), height: px(40), padding: px(4) }}>
              <RemoteImg src={`https://assets.garmoth.com/icons/server-buffs/${k}.png`} alt="" className={cx("h-full w-full", !serverBuff[k] && "opacity-50 grayscale")} fallback={null} />
              {k === "moon" && <span className="absolute text-bad" style={{ right: px(-4), top: px(-5), fontSize: px(11), lineHeight: 1 }}>▲</span>}
            </button>
          ))}
        </div>
      )}
      {/* crystal mini-map */}
      {!compact && hasCrystals && (
        <div className="absolute z-[5] flex flex-col items-center opacity-75 transition-opacity hover:opacity-100" title="Crystal preset of this build"
          style={{ left: px(OX + 177.5 - 88), top: px(220), width: px(176), height: px(105), gap: px(5), fontSize: px(12), lineHeight: px(12) }}>
          <div className="grid" style={{ gridTemplateColumns: `repeat(5, ${px(13)})`, gap: px(2) }}>{CRYSTAL_GRID.map(dot)}</div>
          <div className="grid" style={{ gridTemplateColumns: `repeat(6, ${px(13)})`, gap: px(1) }}>{KHARAZAD_SLOTS.map(dot)}</div>
          {crystalLabel && <p className="max-w-full truncate text-[#86888c]" style={{ marginTop: px(1) }}>{crystalLabel}</p>}
        </div>
      )}
      {!compact && OUTFITS.map(([k, l, t]) => frame(k, l, t, 45, k === "outfit_armor" ? {} : { disabled: true, ghostOf: pieceOf("outfit_armor").id ? "outfit_armor" : undefined }))}
      {Object.keys(POS).filter((k) => !(compact && (k === "back" || k === "book"))).map((k) => frame(k, POS[k][0], POS[k][1], 49, k === "back" ? { disabled: true } : {}))}
      {/* artifact lightstones, stacked beside each artifact */}
      {STONES.map(([k, l]) => {
        const stones = (gear[k]?.sockets ?? []).filter(Boolean);
        if (!stones.length) return null;
        return (
          <div key={k} className="absolute flex flex-col" style={{ left: px(OX + l), top: px(172), gap: px(4) }}>
            {stones.map((s, i) => {
              const sd = db?.sockets.get(s);
              return (
                <div key={i} title={sd?.name} className="overflow-hidden border bg-[rgba(32,34,37,.8)]"
                  style={{ width: px(22), height: px(22), borderRadius: px(3), borderColor: solid(RARITY[sd?.rarity ?? 3]) }}>
                  <RemoteImg src={garmothImg(sd?.img)} className="h-full w-full" alt="" fallback={null} />
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
});

/** Item art: Garmoth's icon, then Pearl Abyss's market icon. */
function ItemImg({ id, img }: { id: number; img?: string | null }) {
  const g = garmothImg(img);
  return (
    <RemoteImg src={g ?? itemIcon(id)} className="relative h-full w-full" alt=""
      fallback={g ? <RemoteImg src={itemIcon(id)} className="relative h-full w-full" alt="" fallback={null} /> : null} />
  );
}

// Garmoth's .enhance-level: white numeral with a red stroke and stacked red glow; .gear-selected outline
const GW_CSS = `
.gw-enh{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;color:#fdfdfd;line-height:1;
  -webkit-text-stroke:1px #f56565;text-shadow:#f56565 0 0 1px,#f56565 0 0 2px,#f56565 0 0 3px,#f56565 0 0 4px,#f56565 0 0 5px,#f56565 0 0 6px;pointer-events:none}
.gw-sel{outline:2px solid #f56565;outline-offset:2px;box-shadow:0 0 14px #f5656580}
`;
