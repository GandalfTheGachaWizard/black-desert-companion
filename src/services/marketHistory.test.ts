import { describe, expect, it } from "vitest";
import { historyView, mergeSamples, type Sample } from "./marketHistory";

const H = 3600_000;
const now = Date.UTC(2026, 11, 18, 12);
const s = (hoursAgo: number, price: number, trades: number, stock: number): Sample => ({ t: now - hoursAgo * H, price, trades, stock });

describe("market history", () => {
  // Garmoth-style 8-hourly samples (cumulative trade counter) for the last 2 days
  const garmoth = [s(48, 100, 1000, 50), s(40, 110, 1100, 40), s(32, 120, 1150, 30), s(24, 120, 1300, 20), s(16, 90, 1400, 60), s(8, 100, 1460, 55), s(0, 105, 1500, 52)];

  it("sold in range = growth of the trade counter, using the sample before the range as baseline", () => {
    const v = historyView(garmoth, "24h", now);
    expect(v.sold).toBe(1500 - 1300);
    expect(v.points.map((p) => p.price)).toEqual([120, 90, 100, 105]); // the 24 h-old sample sits on the edge already
    expect(v.low).toBe(90);
    expect(v.high).toBe(120);
    expect(v.change).toBeCloseTo(((105 - 120) / 120) * 100, 6);
    expect(v.stockNow).toBe(52);
  });

  it("spreads an 8 h delta over the hourly buckets it covers and never loses units", () => {
    const v = historyView(garmoth, "24h", now);
    const total = v.buckets.reduce((a, b) => a + (b.sold ?? 0), 0);
    expect(total).toBeCloseTo(200, 6);
    expect(v.buckets.length).toBe(24);
  });

  it("daily buckets for 7d; a counter reset is skipped instead of going negative", () => {
    const v = historyView([...garmoth.slice(0, 3), s(30, 120, 10, 30), ...garmoth.slice(3)], "7d", now);
    expect(v.buckets.every((b) => b.sold === null || b.sold >= 0)).toBe(true);
    expect(v.sold).toBe(100 + 50 + 1290 + 100 + 60 + 40); // 1150 → 10 skipped, 10 → 1300 counted
  });

  it("price-only history (arsha fallback) has no volume", () => {
    const v = historyView([s(48, 100, 0, 0), s(24, 110, 0, 0), s(0, 120, 0, 0)], "7d", now);
    expect(v.sold).toBeNull();
    expect(v.avg).toBe(110);
  });

  it("merges sources, collapsing samples less than a minute apart", () => {
    const m = mergeSamples([s(1, 1, 1, 1)], [{ ...s(1, 2, 2, 2), t: now - H + 30_000 }, s(0, 3, 3, 3)]);
    expect(m.map((x) => x.price)).toEqual([2, 3]);
  });
});
