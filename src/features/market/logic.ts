import { netAfterTax } from "@/services/marketService";
import type { WatchCategory } from "@/data/watchlist-defaults.mjs";

/** Pure helpers of the Marketplace Tracker (tested in logic.test.ts). */

export type { WatchCategory };
export const CATEGORIES: WatchCategory[] = ["Enhancement", "Accessories", "Materials", "Consumables", "Gear", "Lifeskill"];
export type CategoryFilter = "All" | "Hot" | "Queue" | WatchCategory;

export interface WatchItem {
  id: number;
  enh: number; // tracked enhancement level (0 = base); selects the market band
  cat: WatchCategory;
  fav: boolean;
  below: number | null; // alert when price <= below
  above: number | null; // alert when price >= above
}
export const watchKey = (w: { id: number; enh: number }) => `${w.id}:${w.enh}`;

// ------------------------------------------------------------------ tax
export interface TaxOpts { valuePack: boolean; merchantRing: boolean; familyFame: number }
export interface TaxBreakdown { gross: number; net: number; tax: number; keptPct: number }

export function taxBreakdown(price: number, qty: number, o: TaxOpts): TaxBreakdown {
  const gross = Math.max(0, price) * Math.max(0, qty);
  const net = netAfterTax(gross, o);
  return { gross, net, tax: gross - net, keptPct: netAfterTax(100, o) };
}

// ------------------------------------------------------------------ alerts
export type AlertDir = "below" | "above";
/** Whether a rule's condition holds for `price`. */
export function alertHolds(dir: AlertDir, threshold: number | null, price: number | null | undefined): boolean {
  if (threshold === null || !threshold || !price) return false;
  return dir === "below" ? price <= threshold : price >= threshold;
}
/**
 * Fire once per crossing: the alert fires only when the condition turns true (it was false or unknown before).
 * Returns whether to fire and the new remembered state.
 */
export function crossing(prevHeld: boolean | undefined, dir: AlertDir, threshold: number | null, price: number | null | undefined): { fire: boolean; held: boolean } {
  const held = alertHolds(dir, threshold, price);
  return { fire: held && !prevHeld, held };
}

// ------------------------------------------------------------------ rows / sorting
export interface Row {
  key: string;
  id: number;
  enh: number;
  name: string;
  cat: WatchCategory | null; // null = hot-list item not on the watchlist
  fav: boolean;
  price: number | null;
  change24h: number | null;
  change7d: number | null;
  stock: number | null;
  trades: number | null;
  lastSold: number | null; // epoch ms
  hasAlert: boolean;
}
export type SortKey = "name" | "price" | "change24h" | "change7d" | "stock" | "trades";
export interface Sort { key: SortKey; desc: boolean }

/** Sort rows; null values always go last regardless of direction. */
export function sortRows(rows: Row[], s: Sort): Row[] {
  const dir = s.desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (s.key === "name") return a.name.localeCompare(b.name) * dir;
    const x = a[s.key], y = b[s.key];
    if (x === null && y === null) return a.name.localeCompare(b.name);
    if (x === null) return 1;
    if (y === null) return -1;
    return (x - y) * dir || a.name.localeCompare(b.name);
  });
}

export function filterRows(rows: Row[], cat: CategoryFilter, favOnly: boolean): Row[] {
  return rows.filter((r) => (cat === "All" || cat === "Hot" || r.cat === cat) && (!favOnly || r.fav));
}

/** Dashboard order: favourites first, then the biggest absolute 7-day move. */
export function summaryOrder<T extends { favorite: boolean; change7d: number | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.favorite) - Number(a.favorite) || Math.abs(b.change7d ?? 0) - Math.abs(a.change7d ?? 0));
}

/** Hot-list price move in % (arsha: direction 1 = up, 2 = down; value = silver moved; basePrice is after the move). */
export function hotChangePct(price: number, direction: number, value: number | undefined): number | null {
  if (!value || !price) return null;
  const sign = direction === 2 ? -1 : 1;
  const before = price - sign * value;
  return before > 0 ? ((sign * value) / before) * 100 : null;
}

/** Enhancement label for a market band level: accessories (max 5) use PRI..PEN, gear +1..+15 then PRI..PEN;
 *  other ranges (lifeskill/hunting gear, max ≤ 10) stay +N. */
export function enhLabel(enh: number, maxEnh: number): string {
  if (!enh) return "";
  const roman = ["PRI", "DUO", "TRI", "TET", "PEN", "HEX", "SEP", "OCT", "NOV", "DEC"];
  if (maxEnh <= 5) return roman[enh - 1] ?? `+${enh}`;
  if (enh <= 15) return `+${enh}`;
  return roman[enh - 16] ?? `+${enh}`;
}
