import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { RemoteImg, SearchInput, cx } from "@/components/ui";
import { useDebounced } from "@/lib/hooks";
import { itemIconFallback } from "@/services/marketService";
import { garmothImg } from "@/features/character/garmoth";
import { RARITY } from "@/features/character/GearWheel";
import type { ItemDef } from "@/features/character/logic";
import { GROUPS } from "./math";
import { useEnhanceables } from "./data";

/** Animated bronze success gauge: base chance arc + failstack bonus arc (SVG, CSS transition). */
export function Gauge({ base, total, size = 190 }: { base: number; total: number; size?: number }) {
  const r = size / 2 - 14, c = 2 * Math.PI * r, arc = 0.75; // 270° gauge
  const len = (v: number) => Math.max(0, Math.min(1, v)) * c * arc;
  const rot = 135;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id="bronze" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e8c27a" /><stop offset="55%" stopColor="#b98a42" /><stop offset="100%" stopColor="#7a5524" />
          </linearGradient>
        </defs>
        <g transform={`rotate(${rot} ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2A2F3B" strokeWidth={12} strokeLinecap="round" strokeDasharray={`${c * arc} ${c}`} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#bronze)" strokeWidth={12} strokeLinecap="round"
            strokeDasharray={`${len(total)} ${c}`} style={{ transition: "stroke-dasharray 600ms cubic-bezier(.2,.8,.2,1)" }} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#5c4a2a" strokeWidth={4} strokeLinecap="round"
            strokeDasharray={`${len(base)} ${c}`} style={{ transition: "stroke-dasharray 600ms cubic-bezier(.2,.8,.2,1)" }} />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="num title-display text-[30px] font-semibold leading-none text-gold-hi">{(total * 100).toFixed(total >= 0.9995 ? 0 : 2)}%</div>
        <div className="mt-1 text-[11px] text-ink-2">base {(base * 100).toFixed(base >= 0.9995 ? 0 : 3)}%</div>
        <div className="text-[11px] text-good">+{((total - base) * 100).toFixed(2)}% failstack</div>
      </div>
    </div>
  );
}

export function ItemIcon({ item, size = 36, label }: { item: ItemDef | null | undefined; size?: number; label?: string }) {
  const c = RARITY[item?.rarity ?? 0] ?? RARITY[0];
  return (
    <div className="relative shrink-0 overflow-hidden rounded border bg-[rgba(19,21,22,.92)]" style={{ width: size, height: size, borderColor: c }}>
      {item && <RemoteImg src={garmothImg(item.img) ?? itemIconFallback(item.id)} className="h-full w-full" />}
      {label && <span className="absolute inset-0 flex items-center justify-center font-bold text-white" style={{ fontSize: size * 0.34, WebkitTextStroke: "1px #f56565", textShadow: "0 0 3px #f56565,0 0 5px #f56565" }}>{label}</span>}
    </div>
  );
}

/** Searchable picker over every Garmoth item with an enhancement table. */
export function ItemPicker({ value, onChange }: { value: number; onChange: (id: number) => void }) {
  const { items, db } = useEnhanceables();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 120);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);
  const list = useMemo(() => {
    const t = dq.trim().toLowerCase();
    return items.filter((i) => !t || i.name.toLowerCase().includes(t) || GROUPS[i.enhGroup!]?.name.toLowerCase().includes(t))
      .sort((a, b) => (b.sorting ?? 0) - (a.sorting ?? 0) || a.name.localeCompare(b.name)).slice(0, 60);
  }, [items, dq]);
  const cur = db?.items.get(value);
  return (
    <div ref={ref} className="relative">
      <button type="button" className="flex w-full items-center gap-2.5 rounded-md border border-line bg-frame/70 px-2 py-1.5 text-left hover:border-gold/60" onClick={() => setOpen(!open)}>
        <ItemIcon item={cur} size={34} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold" style={{ color: RARITY[cur?.rarity ?? 0]?.slice(0, 7) }}>{cur?.name ?? (db ? "Pick an item" : "Loading items…")}</div>
          <div className="truncate text-[11px] text-ink-3">{cur?.enhGroup !== undefined && cur?.enhGroup !== null ? GROUPS[cur.enhGroup]?.name : ""}</div>
        </div>
        <ChevronDown size={15} className="text-ink-3" />
      </button>
      {open && (
        <div className="card-hero absolute left-0 right-0 top-full z-40 mt-1 p-1.5 shadow-xl">
          <SearchInput value={q} onChange={setQ} placeholder="Blackstar, Deboreka, Kharazad…" autoFocus />
          <div className="mt-1.5 max-h-80 overflow-auto">
            {list.map((i) => (
              <button key={i.id} type="button" onClick={() => { onChange(i.id); setOpen(false); setQ(""); }}
                className={cx("flex w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-gold-tint", i.id === value && "bg-gold-tint")}>
                <ItemIcon item={i} size={26} />
                <span className="min-w-0 flex-1 truncate text-[12.5px]" style={{ color: RARITY[i.rarity]?.slice(0, 7) }}>{i.name}</span>
                <span className="shrink-0 text-[10.5px] text-ink-3">{GROUPS[i.enhGroup!]?.name}</span>
              </button>
            ))}
            {!list.length && <div className="p-2 text-[12.5px] text-ink-3">No enhanceable item matches.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
