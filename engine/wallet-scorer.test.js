import { describe, expect, it } from "vitest";
import { WalletScorer } from "./wallet-scorer.js";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.parse("2026-10-01T00:00:00.000Z");

// Builds `count` closed trades spread over `days`, one every `step` days.
function history(returns, { start = START, stepDays = 2 } = {}) {
  return returns.map((value, index) => ({
    mint: `mint${index % 5}`,
    pnlSol: value,
    returnPercent: value,
    closedAt: start + index * stepDays * DAY,
  }));
}

const scorer = new WalletScorer();

describe("WalletScorer", () => {
  it("refuses to score a wallet with too little history", () => {
    const result = scorer.score({ address: "w1", closedTrades: history([5, -2, 3]) });

    expect(result.status).toBe("INSUFFICIENT_DATA");
    expect(result.score).toBeNull();
    expect(result.grade).toBeNull();
    expect(result.exclusions[0]).toMatch(/closed trades/);
  });

  it("refuses a wallet concentrated in one token", () => {
    const trades = history(Array.from({ length: 25 }, () => 4)).map((trade) => ({
      ...trade,
      mint: "same-mint",
    }));
    const result = scorer.score({ address: "w1", closedTrades: trades });

    expect(result.status).toBe("INSUFFICIENT_DATA");
    expect(result.exclusions[0]).toMatch(/token/);
  });

  it("refuses a wallet whose whole history is a single day", () => {
    const trades = history(
      Array.from({ length: 25 }, () => 4),
      { stepDays: 0 },
    );
    const result = scorer.score({ address: "w1", closedTrades: trades });

    expect(result.status).toBe("INSUFFICIENT_DATA");
    expect(result.exclusions[0]).toMatch(/day/);
  });

  it("ranks a consistent profitable wallet above the follow floor", () => {
    const returns = [
      ...Array.from({ length: 20 }, () => 5),
      ...Array.from({ length: 5 }, () => -2),
    ];
    const result = scorer.score({ address: "good", closedTrades: history(returns) });

    expect(result.status).toBe("EVALUATED");
    expect(result.score).toBeGreaterThanOrEqual(55);
    expect(result.grade).toMatch(/[ABC]/);
    expect(result.metrics.winRate).toBe(80);
    expect(result.exclusions).toEqual([]);
  });

  it("never lets one lucky trade carry a wallet", () => {
    const returns = [...Array.from({ length: 24 }, () => -1), 100];
    const result = scorer.score({ address: "lucky", closedTrades: history(returns) });

    expect(result.status).toBe("EVALUATED");
    expect(result.score).toBeLessThanOrEqual(15);
    expect(result.exclusions).toContain("Profit depends on a single trade.");
  });

  it("caps a wallet whose profit is concentrated in one trade", () => {
    const returns = [...Array.from({ length: 24 }, () => 1), 56];
    const result = scorer.score({ address: "concentrated", closedTrades: history(returns) });

    expect(result.score).toBeLessThanOrEqual(40);
    expect(result.exclusions).toContain("More than 60% of profit came from one trade.");
    expect(result.metrics.bestTradeShare).toBe(70);
  });

  it("does not score an unprofitable history highly", () => {
    const returns = Array.from({ length: 25 }, (_, i) => (i % 3 === 0 ? 4 : -6));
    const result = scorer.score({ address: "loser", closedTrades: history(returns) });

    expect(result.score).toBeLessThanOrEqual(20);
    expect(result.exclusions).toContain("Closed-trade history is not profitable.");
  });

  it("rejects malformed profiles", () => {
    expect(() => scorer.score(null)).toThrow();
    expect(() => scorer.score({ closedTrades: [] })).toThrow();
  });
});
