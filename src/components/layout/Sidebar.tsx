import { PAGES } from "@/app/pages";
import { navigate, type PageId } from "@/app/router";
import { cx } from "@/components/ui";
import { BottomDock } from "./BottomDock";

export function Sidebar({ active }: { active: PageId }) {
  return (
    <nav aria-label="Main" className="flex w-[232px] shrink-0 flex-col border-r border-line bg-panel max-[1150px]:w-[60px]">
      <ul className="flex-1 space-y-0.5 overflow-auto p-2.5 pt-3 max-[1150px]:px-1.5">
        {PAGES.map((p, i) => {
          const on = p.id === active;
          const Icon = p.icon;
          const head = p.group && p.group !== PAGES[i - 1]?.group;
          return (
            <li key={p.id}>
              {head && <div className="px-4 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-3 max-[1150px]:hidden">{p.group}</div>}
              {head && <div className="mx-2 my-1.5 hidden border-t border-line max-[1150px]:block" />}
              <button type="button" onClick={() => navigate(p.id)} title={p.label}
                className={cx("relative flex h-10 w-full items-center gap-3 rounded-md pl-4 pr-3 text-left text-[13.5px] transition-colors max-[1150px]:justify-center max-[1150px]:px-0",
                  on ? "bg-gradient-to-r from-gold/15 to-transparent text-gold-hi" : "text-ink-2 hover:bg-elevated hover:text-ink")}>
                {on && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-gold" />}
                <Icon size={18} className={on ? "text-gold" : "text-gold/70"} />
                <span className="max-[1150px]:hidden">{p.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <BottomDock />
    </nav>
  );
}