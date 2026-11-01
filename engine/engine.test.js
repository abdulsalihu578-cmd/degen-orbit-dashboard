import { describe, it, expect } from "vitest";
import { DeejarhEngine } from "./index.js";

describe("DEEJARH AI Engine", () => {
  it("starts in paper-trading mode", () => {
    const engine = new DeejarhEngine(1000);

    expect(engine.config.liveTrading).toBe(false);
    expect(engine.getPortfolio().cash).toBe(1000);
  });

  it("manages multiple open positions", () => {
    const engine = new DeejarhEngine(1000);

    engine.portfolio.openPosition("TOKEN_A", 50, 1);
    engine.portfolio.openPosition("TOKEN_B", 50, 2);

    expect(engine.getPortfolio().openPositions).toBe(2);
  });

  it("activates the emergency stop", () => {
    const engine = new DeejarhEngine(1000);

    engine.emergencyStop();

    expect(
      engine.risk.evaluateTrade({
        amountUSD: 5,
        liquidityUSD: 20000,
        riskScore: 10
      }).approved
    ).toBe(false);
  });
});
