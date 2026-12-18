import { type ReactNode, useEffect, useId, useState } from "react";
import { X, Minus, Plus, Search, Loader2, AlertTriangle, Inbox } from "lucide-react";
import { imgSrc } from "@/services/http";
import { clamp } from "@/lib/format";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ title, actions, children, className, hero, bodyClass, id }: {
  title?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; hero?: boolean; bodyClass?: string; id?: string;
}) {
  return (
    <section id={id} className={cx(hero ? "card-hero" : "card", "flex min-h-0 flex-col", className)}>
      {(title || actions) && (
        <header className="flex items-center gap-2 border-b border-line/70 px-4 py-2.5">
          {title && <h3 className="title-display text-[14px] font-semibold uppercase text-gold">{title}</h3>}
          <div className="ml-auto flex items-center gap-1.5">{actions}</div>
        </header>
      )}
      <div className={cx("min-h-0 flex-1 p-4", bodyClass)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <div className="min-w-0">
        <h1 className="title-display text-[26px] font-semibold leading-none text-gold-hi">{title}</h1>
        {subtitle && <p className="mt-1.5 text-ink-2">{subtitle}</p>}
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Pill({ on, onClick, children, title }: { on?: boolean; onClick?: () => void; children: ReactNode; title?: string }) {
  return (
    <button type="button" title={title} className={cx("pill", on && "pill-on")} onClick={onClick} aria-pressed={!!on}>
      {children}
    </button>
  );
}

export function PillGroup<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Pill key={o.id} on={o.id === value} onClick={() => onChange(o.id)}>{o.label}</Pill>
      ))}
    </div>
  );
}

/** Underlined sub-navigation (Enhancing sub-tabs, Lifeskill pills…). */
export function SubTabs<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string; icon?: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="mb-4 flex gap-1 border-b border-line">
      {options.map((o) => (
        <button key={o.id} type="button" onClick={() => onChange(o.id)}
          className={cx("-mb-px flex items-center gap-1.5 border-b-2 px-3.5 py-2 text-[13px] transition-colors",
            o.id === value ? "border-gold text-gold-hi" : "border-transparent text-ink-2 hover:text-ink")}>
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, title }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; title?: string }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-2" title={title}>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cx("relative h-[18px] w-8 rounded-full border transition-colors", checked ? "border-gold bg-gold/80" : "border-line bg-frame")}>
        <span className={cx("absolute top-[2px] h-3 w-3 rounded-full transition-all", checked ? "left-[15px] bg-[#1a1408]" : "left-[2px] bg-ink-3")} />
      </button>
      {label && <span className={checked ? "text-ink" : undefined}>{label}</span>}
    </label>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-3.5 w-3.5 accent-[#C8A256]" />
      {label}
    </label>
  );
}

export function Stepper({ value, onChange, min = 0, max = 9999, step = 1, className, width = "w-14" }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string; width?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (v: number) => onChange(clamp(Number.isFinite(v) ? v : min, min, max));
  return (
    <div className={cx("inline-flex h-8 items-stretch overflow-hidden rounded-md border border-line bg-frame/70", className)}>
      <button type="button" className="px-2 text-ink-2 hover:bg-elevated hover:text-gold-hi disabled:opacity-30" disabled={value <= min} onClick={() => commit(value - step)} aria-label="decrease"><Minus size={13} /></button>
      <input className={cx("num bg-transparent text-center outline-none", width)} value={text} inputMode="numeric"
        onChange={(e) => setText(e.target.value)} onBlur={() => commit(Number(text))} onKeyDown={(e) => e.key === "Enter" && commit(Number(text))} />
      <button type="button" className="px-2 text-ink-2 hover:bg-elevated hover:text-gold-hi disabled:opacity-30" disabled={value >= max} onClick={() => commit(value + step)} aria-label="increase"><Plus size={13} /></button>
    </div>
  );
}

/** Number input that commits on blur/Enter and accepts "2.5b", "850m", "12k" shorthand. */
export function NumberField({ value, onChange, className, placeholder, silver }: { value: number; onChange: (v: number) => void; className?: string; placeholder?: string; silver?: boolean }) {
  const [text, setText] = useState(value ? String(value) : "");
  useEffect(() => setText(value ? (silver ? value.toLocaleString("en-US") : String(value)) : ""), [value, silver]);
  const commit = () => onChange(parseAmount(text));
  return (
    <input className={cx("field num", className)} value={text} placeholder={placeholder} inputMode="decimal"
      onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
  );
}
export function parseAmount(t: string): number {
  const m = t.trim().toLowerCase().replace(/[, _]/g, "").match(/^(-?\d*\.?\d+)([kmbt]?)$/);
  if (!m) return 0;
  const mult = { "": 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[m[2] as "" | "k" | "m" | "b" | "t"];
  return Number(m[1]) * mult;
}

export function SearchInput({ value, onChange, placeholder, className, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; autoFocus?: boolean }) {
  return (
    <div className={cx("relative", className)}>
      <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
      <input autoFocus={autoFocus} className="field w-full pl-8 pr-7" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {value && <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink" onClick={() => onChange("")} aria-label="clear"><X size={13} /></button>}
    </div>
  );
}

export function Select<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; className?: string }) {
  return (
    <select className={cx("field cursor-pointer pr-7", className)} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => <option key={o.id} value={o.id} className="bg-panel">{o.label}</option>)}
    </select>
  );
}

export function Modal({ open, onClose, title, children, width = "max-w-lg", footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: string; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  const titleId = useId();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cx("card-hero flex max-h-full w-full flex-col", width)} onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center border-b border-line px-5 py-3">
          <h3 id={titleId} className="title-display text-[15px] font-semibold text-gold-hi">{title}</h3>
          <button type="button" className="btn-ghost ml-auto" onClick={onClose} aria-label="close"><X size={16} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Stat({ label, value, sub, tone, icon, big }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" | "warn" | "gold"; icon?: ReactNode; big?: boolean }) {
  const toneCls = tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : tone === "gold" ? "text-gold-hi" : "text-ink";
  return (
    <div className="flex min-w-0 items-start gap-3">
      {icon && <div className="mt-0.5 text-gold">{icon}</div>}
      <div className="min-w-0">
        <div className="text-[11.5px] text-ink-2">{label}</div>
        <div className={cx("num truncate font-semibold", big ? "title-display text-[26px] leading-tight" : "text-[18px]", toneCls)}>{value}</div>
        {sub && <div className="truncate text-[11.5px] text-ink-3">{sub}</div>}
      </div>
    </div>
  );
}

export function Bar({ value, max, tone = "gold", className }: { value: number; max: number; tone?: "gold" | "good" | "bad" | "warn" | "info" | "epic"; className?: string }) {
  const w = max > 0 ? clamp((value / max) * 100, 0, 100) : 0;
  const bg = { gold: "bg-gradient-to-r from-[#9c7634] to-gold-hi", good: "bg-good", bad: "bg-bad", warn: "bg-warn", info: "bg-info", epic: "bg-epic" }[tone];
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-line/80", className)}>
      <div className={cx("h-full rounded-full transition-[width] duration-500", bg)} style={{ width: `${w}%` }} />
    </div>
  );
}

export function Chip({ children, tone, title }: { children: ReactNode; tone?: "good" | "bad" | "warn" | "gold" | "info" | "epic"; title?: string }) {
  const cls = {
    good: "border-good/40 bg-good/10 text-good", bad: "border-bad/40 bg-bad/10 text-bad", warn: "border-warn/40 bg-warn/10 text-warn",
    gold: "border-gold/50 bg-gold-tint text-gold-hi", info: "border-info/40 bg-info/10 text-info", epic: "border-epic/40 bg-epic/10 text-epic",
  }[tone ?? "gold"];
  return <span title={title} className={cx("inline-flex h-5 items-center whitespace-nowrap rounded-full border px-2 text-[11px] font-medium", tone ? cls : "border-line bg-elevated text-ink-2")}>{children}</span>;
}

/** Remote image through the caching image proxy; falls back to a neutral frame. */
export function RemoteImg({ src, alt = "", className, fallback }: { src?: string | null; alt?: string; className?: string; fallback?: ReactNode }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <>{fallback ?? <div className={cx("rounded bg-elevated", className)} />}</>;
  return <img src={imgSrc(src)} alt={alt} className={className} loading="lazy" draggable={false} onError={() => setBad(true)} />;
}

export const GRADE_COLORS = ["#c8c8c8", "#8bd16a", "#5aa6f0", "#e8c34a", "#e8743a", "#e04848"];

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="flex h-full min-h-24 items-center justify-center gap-2 text-ink-2"><Loader2 size={16} className="animate-spin text-gold" />{label}</div>;
}
export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-bad/40 bg-bad/10 p-3 text-[13px] text-bad">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 break-words">{error}</div>
      {onRetry && <button type="button" className="btn h-7" onClick={onRetry}>Retry</button>}
    </div>
  );
}
export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 p-6 text-center">
      <div className="text-gold/70">{icon ?? <Inbox size={26} />}</div>
      <div className="font-medium text-ink">{title}</div>
      {children && <div className="max-w-sm text-[12.5px] text-ink-2">{children}</div>}
    </div>
  );
}
/** "Data: Garmoth · updated 2h ago (offline copy)" footer line. */
export function SourceNote({ children, stale }: { children: ReactNode; stale?: boolean }) {
  return <div className={cx("mt-2 text-[11px]", stale ? "text-warn" : "text-ink-3")}>{children}{stale && " · offline copy"}</div>;
}