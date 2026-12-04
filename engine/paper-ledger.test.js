import { describe, expect, it } from "vitest";
import { PaperLedger, maxDrawdown } from "./paper-ledger.js";

const row = (overrides = {}) => ({
  tokenAddress: "mint1",
  symbol: "TEST",
  sourceWallet: "wallet1",
  amountUsd: 10,
  entryPriceUsd: 1,
  exitPriceUsd: 1.2,
  pnlUsd: 1.8,
  ...overrides,
});

describe("PaperLedger", () => {
  it("records a closed trade and derives its return", () => {
    const ledger = new PaperLedger(1000);
    const record = ledger.record(row());

    expect(record.returnPercent).toBe(18);
    expect(record.closedAt).toBeTypeOf("number");
    expect(ledger.records).toHaveLength(1);
  });

  it("rejects records without a usable entry, exit or P&L", () => {
    const ledger = new PaperLedger(1000);
    expect(() => ledger.record(row({ entryPriceUsd: 0 }))).toThrow();
    expect(() => ledger.record(row({ pnlUsd: Number.NaN }))).toThrow();
    expect(() => ledger.record(row({ tokenAddress: "" }))).toThrow();
  });

  it("summarises win rate, profit factor and net P&L", () => {
    const ledger = new PaperLedger(1000);
    ledger.record(row({ pnlUsd: 2 }));
    ledger.record(row({ pnlUsd: -1 }));
    ledger.record(row({ pnlUsd: 4 }));

    const summary = ledger.summary();
    expect(summary.trades).toBe(3);
    expect(summary.wins).toBe(2);
    expect(summary.losses).toBe(1);
    expect(summary.winRate).toBe(66.67);
    expect(summary.netPnlUsd).toBe(5);
    expect(summary.profitFactor).toBe(6);
    expect(summary.equityUsd).toBe(1005);
  });

  it("measures copy fidelity only where both returns exist", () => {
    const ledger = new PaperLedger(1000);
    ledger.record(row({ pnlUsd: 1, traderReturnPercent: 30 }));
    ledger.record(row({ pnlUsd: -0.5, traderReturnPercent: 5 }));

    const summary = ledger.summary();
    expect(summary.fidelitySamples).toBe(2);
    // (10% - 30%) and (-5% - 5%) → mean -15%.
    expect(summary.copyFidelityPercent).toBe(-15);
  });

  it("reports max drawdown of the cumulative P&L curve", () => {
    const records = [{ pnlUsd: 10 }, { pnlUsd: -25 }, { pnlUsd: 5 }];
    expect(maxDrawdown(records, 1000)).toEqual({
      maxDrawdownUsd: 25,
      maxDrawdownPercent: 2.48,
    });
  });

  it("groups outcomes by source wallet", () => {
    const ledger = new PaperLedger(1000);
    ledger.record(row({ sourceWallet: "a", pnlUsd: 3 }));
    ledger.record(row({ sourceWallet: "b", pnlUsd: -2 }));

    const byTrader = ledger.byTrader();
    expect(byTrader[0].address).toBe("a");
    expect(byTrader[0].netPnlUsd).toBe(3);
    expect(byTrader[1].netPnlUsd).toBe(-2);
  });
});
