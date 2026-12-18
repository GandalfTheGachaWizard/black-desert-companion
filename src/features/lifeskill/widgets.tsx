import { useState, type ReactNode } from "react";
import { Settings2 } from "lucide-react";
import { Modal, RemoteImg, Select, Stepper, Toggle, cx, GRADE_COLORS } from "@/components/ui";
import { itemIcon, itemIconFallback } from "@/services/marketService";
import { levelLabel, masteryFromLevel, SKILLS, TIERS, type LifeData, type Skill } from "./logic";
import { itemGrade, itemName } from "./data";
import { useLife, type TableSort } from "./store";

export const SKILL_LABEL: Record<Skill, string> = { cooking: "Cooking", alchemy: "Alchemy", processing: "Processing" };

/** Item icon: market CDN, Garmoth art as fallback. */
export function ItemIcon({ id, px = 22 }: { id: number; px?: number }) {
  const cls = px >= 30 ? "size-8 shrink-0 rounded" : px >= 26 ? "size-7 shrink-0 rounded" : "size-[22px] shrink-0 rounded";
  return <RemoteImg src={itemIcon(id)} className={cls} fallback={<RemoteImg src={itemIconFallback(id)} className={cls} />} />;
}
export function ItemLine({ d, id, px, sub, className }: { d: LifeData | null; id: number; px?: number; sub?: ReactNode; className?: string }) {
  const grade = itemGrade(d, id);
  return (
    <span className={cx("flex min-w-0 items-center gap-2", className)}>
      <ItemIcon id={id} px={px} />
      <span className="min-w-0">
        <span className="block truncate" style={{ color: grade ? GRADE_COLORS[grade] : undefined }}>{itemName(d, id)}</span>
        {sub && <span className="block truncate text-[11px] text-ink-3">{sub}</span>}
      </span>
    </span>
  );
}

const LEVEL_OPTIONS = TIERS.flatMap(([name, off, max]) => Array.from({ length: max }, (_, i) => ({ id: String(off + i + 1), label: `${name} ${i + 1}` })));

/** "My life skills": levels, mastery and craft timing used by every calculator on the page. */
export function LifeSettingsButton() {
  const [open, setOpen] = useState(false);
  const s = useLife();
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} title="Levels, mastery and craft timing">
        <Settings2 size={14} />My life skills
        <span className="text-[11.5px] text-ink-3">{SKILLS.map((k) => `${SKILL_LABEL[k][0]} ${levelLabel(s.levels[k])} · ${s.mastery[k]}`).join(" | ")}</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} width="max-w-2xl" title="My life skills" footer={<button type="button" className="btn" onClick={() => setOpen(false)}>Done</button>}>
        <div className="space-y-4 text-[13px]">
          <table className="tbl">
            <thead><tr><th>Skill</th><th>Level</th><th>Mastery</th><th className="text-right">from level alone</th></tr></thead>
            <tbody>
              {SKILLS.map((k) => (
                <tr key={k}>
                  <td className="font-medium">{SKILL_LABEL[k]}</td>
                  <td><Select className="w-40" value={String(s.levels[k])} onChange={(v) => s.set({ levels: { ...s.levels, [k]: Number(v) } })} options={LEVEL_OPTIONS} /></td>
                  <td><Stepper value={s.mastery[k]} onChange={(v) => s.set({ mastery: { ...s.mastery, [k]: v } })} min={0} max={3000} step={50} width="w-20" /></td>
                  <td className="num text-right text-ink-3">{masteryFromLevel(s.levels[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[11.5px] text-ink-3">Mastery = levels + life-skill gear, lightstones, crystals and buffs (see your in-game Life Skill Mastery). Level picks the yield table; mastery raises max-yield and rare-proc chances (cooking / alchemy) and mass-processing batches.</p>
          <div className="grid grid-cols-[180px_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
            <span className="text-ink-2">Seconds per cook</span>
            <Stepper value={s.cookingSeconds} onChange={(v) => s.set({ cookingSeconds: Math.max(1.1, v) })} min={1.1} max={60} step={0.1} width="w-16" />
            <span className="text-ink-2">Seconds per alchemy craft</span>
            <Stepper value={s.alchemySeconds} onChange={(v) => s.set({ alchemySeconds: Math.max(1.1, v) })} min={1.1} max={60} step={0.1} width="w-16" />
            <span className="text-ink-2">Processing success %</span>
            <Stepper value={s.processingSuccess} onChange={(v) => s.set({ processingSuccess: v })} min={1} max={100} step={1} width="w-16" />
            <span className="text-ink-2">Mass processing</span>
            <Toggle checked={s.massProcess} onChange={(v) => s.set({ massProcess: v })} label="Chopping / heating / drying / filtering / shaking / grinding use mass-process batches" />
          </div>
          <div className="flex flex-wrap gap-4 border-t border-line pt-3">
            <Toggle checked={s.sellRare} onChange={(v) => s.set({ sellRare: v })} label="Sell rare (blue) procs" />
            <Toggle checked={s.sellSides} onChange={(v) => s.set({ sellSides: v })} label="Count side procs" />
            <Toggle checked={s.treasures} onChange={(v) => s.set({ treasures: v })} label="Count crafting treasures (NPC value)" />
            <Toggle checked={s.craftSubs} onChange={(v) => s.set({ craftSubs: v })} label="Craft ingredients yourself when cheaper" />
          </div>
        </div>
      </Modal>
    </>
  );
}

// ------------------------------------------------------------------ sortable tables
/** A column the user can sort by: `get` returns the value (null/undefined sort last), `text` sorts alphabetically. */
export interface SortCol<R> { id: string; get: (r: R) => number | string | null | undefined; text?: boolean }

/** Sort rows by the table's saved column (bdc:lifeskill → sorts[table]); nulls always last, ties keep input order. */
export function sortBy<R>(rows: R[], cols: SortCol<R>[], sort: TableSort): R[] {
  const col = cols.find((c) => c.id === sort.key) ?? cols[0];
  const dir = sort.desc ? -1 : 1;
  return rows
    .map((r, i) => ({ r, i, v: col.get(r) }))
    .sort((a, b) => {
      const an = a.v === null || a.v === undefined || (typeof a.v === "number" && Number.isNaN(a.v));
      const bn = b.v === null || b.v === undefined || (typeof b.v === "number" && Number.isNaN(b.v));
      if (an || bn) return an === bn ? a.i - b.i : an ? 1 : -1;
      const c = typeof a.v === "string" || typeof b.v === "string" ? String(a.v).localeCompare(String(b.v)) : (a.v as number) - (b.v as number);
      return c ? c * dir : a.i - b.i;
    })
    .map((x) => x.r);
}

/** The saved sort of a table and a setter; clicking the active column flips direction, a new one starts high → low
 *  (A → Z for text columns). */
export function useTableSort(table: string, fallback: TableSort) {
  const sorts = useLife((s) => s.sorts) ?? {};
  const set = useLife((s) => s.set);
  const sort = sorts[table] ?? fallback;
  const toggle = (key: string, text = false) =>
    set({ sorts: { ...sorts, [table]: sort.key === key ? { key, desc: !sort.desc } : { key, desc: !text } } });
  return { sort, toggle };
}

/** Clickable header cell: ▾ / ▴ on the active column. */
export function SortTh({ id, sort, onSort, text, className, title, children }: {
  id: string; sort: TableSort; onSort: (key: string, text?: boolean) => void; text?: boolean; className?: string; title?: string; children: ReactNode;
}) {
  const on = sort.key === id;
  return (
    <th className={cx(className, "cursor-pointer select-none whitespace-nowrap hover:text-ink", on && "text-gold-hi")} title={title}
      aria-sort={on ? (sort.desc ? "descending" : "ascending") : "none"} onClick={() => onSort(id, text)}>
      {children}{on ? (sort.desc ? " ▾" : " ▴") : ""}
    </th>
  );
}
