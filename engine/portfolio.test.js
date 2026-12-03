import { describe, it, expect } from "vitest";
import CONFIG from "./config.js";
import { PortfolioManager } from "./portfolio.js";
import { PositionSizer } from "./position-sizer.js";

const feePercent = CONFIG.fees.paperTradingFeePercent;

describe("paper portfolio balance, fees and P&L", () => {
  it("charges the paper fee on entry and keeps the balance consistent", () => {
    const portfolio = new PortfolioManager(1000);
    const entryFee = 100 * feePercent / 100;

    portfolio.openPosition("TOKEN_A", 100, 1);

    expect(portfolio.cash).toBeCloseTo(1000 - 100 - entryFee, 6);
    expect(portfolio.feesPaidUSD).toBeCloseTo(entryFee, 6);

    const summary = portfolio.getSummary();
    expect(summary.openPositions).toBe(1);
    expect(summary.investedValue).toBeCloseTo(100 + entryFee, 6);
    // Unrealised P&L starts at minus the round-trip fee, not zero.
    expect(summary.unrealizedPnL).toBeCloseTo(-2 * entryFee, 6);
    expect(summary.totalEquity).toBeCloseTo(1000 - 2 * entryFee, 6);
    expect(summary.realizedPnL).toBe(0);
  });

  it("marks unrealised P&L to market, net of the exit fee", () => {
    const portfolio = new PortfolioManager(1000);
    portfolio.openPosition("TOKEN_A", 100, 1);

    portfolio.updatePrice("TOKEN_A", 1.1);

    const grossValue = 110;
    const exitFee = grossValue * feePercent / 100;
    const entryFee = 100 * feePercent / 100;
    const summary = portfolio.getSummary();

    expect(summary.openValue).toBeCloseTo(grossValue, 6);
    expect(summary.unrealizedPnL).toBeCloseTo(grossValue - exitFee - 100 - entryFee, 6);
    expect(summary.totalEquity).toBeCloseTo(portfolio.cash + 100 + entryFee + summary.unrealizedPnL, 6);
  });

  it("realises net P&L on close and returns cash to the balance", () => {
    const portfolio = new PortfolioManager(1000);
    portfolio.openPosition("TOKEN_A", 100, 1);
    portfolio.updatePrice("TOKEN_A", 1.1);

    const closed = portfolio.closePosition("TOKEN_A");
    const entryFee = 100 * feePercent / 100;
    const exitFee = 110 * feePercent / 100;
    const expectedPnL = 110 - exitFee - 100 - entryFee;

    expect(closed.profitLoss).toBeCloseTo(expectedPnL, 6);
    expect(closed.proceeds).toBeCloseTo(110 - exitFee, 6);
    expect(closed.feesUSD).toBeCloseTo(entryFee + exitFee, 6);
    expect(portfolio.realizedPnL).toBeCloseTo(expectedPnL, 6);
    expect(portfolio.cash).toBeCloseTo(1000 + expectedPnL, 6);
    expect(portfolio.getSummary().openPositions).toBe(0);
  });

  it("refuses duplicate positions, over-exposure and unaffordable entries", () => {
    const portfolio = new PortfolioManager(1000);
    portfolio.openPosition("TOKEN_A", 100, 1);

    expect(() => portfolio.openPosition("TOKEN_A", 100, 1)).toThrow(/already exists/);
    expect(() => portfolio.openPosition("TOKEN_B", 500, 1)).toThrow(/exposure/);
    expect(() => portfolio.openPosition("TOKEN_C", 900, 1)).toThrow(/Insufficient/);
  });
});

describe("paper position sizing", () => {
  it("caps the size at the allocation limit and at available cash", () => {
    const sizer = new PositionSizer();
    const sized = sizer.calculate({
      portfolioValue: 1000,
      availableCash: 1000,
      allocationPercent: 5,
      maxAllocationPercent: CONFIG.risk.maxTradeRiskPercent
    });
    expect(sized.amountUSD).toBeCloseTo(10, 6);
    expect(sized.allocationPercent).toBe(CONFIG.risk.maxTradeRiskPercent);

    const capped = sizer.calculate({
      portfolioValue: 1000,
      availableCash: 4,
      allocationPercent: 5,
      maxAllocationPercent: 1
    });
    expect(capped.amountUSD).toBe(4);
  });
});
