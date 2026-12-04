import { describe, expect, it } from "vitest";
import { WashTradingDetector } from "./wash-trading.js";

const detector = new WashTradingDetector();
const T = Date.parse("2026-12-04T10:00:00.000Z");

const buy = (mint, blockTime, overrides = {}) => ({
  mint,
  side: "BUY",
  priceUsd: 1,
  usdValue: 100,
  blockTime,
  ...overrides,
});
const sell = (mint, blockTime, overrides = {}) => ({
  mint,
  side: "SELL",
  priceUsd: 1,
  usdValue: 100,
  blockTime,
  ...overrides,
});

describe("WashTradingDetector", () => {
  it("leaves an ordinary wallet unsuspected", () => {
    const result = detector.evaluate({
      address: "w1",
      trades: [buy("a", T), sell("a", T + 10 * 60 * 1000)],
    });

    expect(result.suspected).toBe(false);
    expect(result.signals).toEqual([]);
    expect(result.roundTrips).toBe(0);
  });

  it("flags quick same-price round trips and churn", () => {
    const result = detector.evaluate({
      address: "w1",
      trades: [buy("a", T), sell("a", T + 30000)],
    });

    const codes = result.signals.map((s) => s.code);
    expect(codes).toContain("ROUND_TRIPS");
    expect(codes).toContain("CHURN");
    expect(result.suspected).toBe(true);
    expect(result.confidence).toBeGreaterThanOrEqual(0.5);
  });

  it("flags dust-sized round trips", () => {
    const result = detector.evaluate({
      address: "w1",
      trades: [buy("a", T, { usdValue: 5 }), sell("a", T + 10000, { usdValue: 5 })],
    });

    expect(result.signals.map((s) => s.code)).toContain("DUST_ROUND_TRIPS");
  });

  it("flags a cluster that shares one funder", () => {
    const result = detector.evaluate({
      address: "w1",
      trades: [],
      cluster: {
        wallets: [{ funder: "f1" }, { funder: "f1" }, { funder: "f2" }],
      },
    });

    const codes = result.signals.map((s) => s.code);
    expect(codes).toContain("SHARED_FUNDER");
    expect(codes).toContain("WALLET_CLUSTER");
    expect(result.suspected).toBe(true);
  });

  it("records coordinated buys without overstating confidence", () => {
    const result = detector.evaluate({
      address: "w1",
      trades: [],
      coTrades: [
        { mint: "a", walletCount: 4, windowMs: 30000 },
        { mint: "b", walletCount: 3, windowMs: 45000 },
      ],
    });

    expect(result.signals.map((s) => s.code)).toContain("COORDINATED_BUYS");
    expect(result.suspected).toBe(false);
    expect(result.confidence).toBeCloseTo(0.25);
  });

  it("ignores malformed observations", () => {
    const result = detector.evaluate({ trades: [null, { mint: "a", side: "X" }] });
    expect(result.trades).toBe(0);
    expect(result.suspected).toBe(false);
  });
});
