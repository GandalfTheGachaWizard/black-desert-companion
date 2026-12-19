import { describe, expect, it } from "vitest";
import { countdown, parseQueue } from "./marketQueue";

const NOW = 1_797_660_000_000;
describe("registration queue", () => {
  it("parses arsha's list, converts liveAt to ms and sorts by go-live time", () => {
    const q = parseQueue([
      { name: "Fallen God's Armor", id: 719898, sid: 4, price: 80_500_000_000, liveAt: 1_797_660_765 },
      { name: "Deboreka Necklace", id: 11653, sid: 4, price: 10_900_000_000, liveAt: 1_797_660_581 },
    ], NOW);
    expect(q.map((x) => x.id)).toEqual([11653, 719898]);
    expect(q[0]).toEqual({ id: 11653, sid: 4, name: "Deboreka Necklace", price: 10_900_000_000, liveAt: 1_797_660_581_000 });
  });
  it("accepts a single object, empty answers and junk", () => {
    expect(parseQueue({ name: "X", id: 1, sid: 0, price: 5, liveAt: 1_797_660_100 }, NOW)).toHaveLength(1);
    expect(parseQueue({}, NOW)).toEqual([]);
    expect(parseQueue([], NOW)).toEqual([]);
    expect(parseQueue("oops", NOW)).toEqual([]);
  });
  it("drops entries that went live more than a minute ago", () => {
    expect(parseQueue([{ id: 1, liveAt: (NOW - 120_000) / 1000 }, { id: 2, liveAt: (NOW - 30_000) / 1000 }], NOW).map((x) => x.id)).toEqual([2]);
  });
  it("formats the countdown", () => {
    expect(countdown(NOW + 245_000, NOW)).toBe("4:05");
    expect(countdown(NOW + 2 * 3600_000 + 5 * 60_000, NOW)).toBe("2h 05m");
    expect(countdown(NOW - 1, NOW)).toBe("live");
  });
});
