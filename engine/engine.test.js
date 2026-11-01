import { describe, it, expect } from "vitest";
import { SignalEngine } from "./signal-engine.js";
import { ExitEngine } from "./exit-engine.js";
import { TokenDiscovery } from "./token-discovery.js";
import { MarketMonitor } from "./market-monitor.js";

describe("DEEJARH AI core tests", () => {
  it("blocks tokens with insufficient liquidity", () => {
    const engine = new SignalEngine();

    const result = engine.evaluate({
      priceChange5m: 5,
      priceChange1h: 10,
      volume24hUSD: 50000,
      liquidityUSD: 5000,
      riskScore: 10
    });

    expect(result.signal).toBe("BLOCK");
  });

  it("generates a paper buy candidate", () => {
    const engine = new SignalEngine();

    const result = engine.evaluate({
      priceChange5m: 5,
      priceChange1h: 10,
      volume24hUSD: 50000,
      liquidityUSD: 20000,
      riskScore: 20
    });

    expect(result.signal).toBe("PAPER_BUY_CANDIDATE");
  });

  it("detects a stop-loss condition", () => {
    const engine = new ExitEngine();

    const result = engine.evaluate(
      { entryPrice: 1, currentPrice: 0.85, stopLossPercent: 10 },
      { liquidityChange5m: 0, sellabilityVerified: true }
    );

    expect(result.action).toBe("SELL_SIGNAL");
  });

  it("rejects incomplete market data", () => {
    const engine = new MarketMonitor();
    const result = engine.analyzeMarket({});

    expect(result.status).toBe("UNVERIFIED");
  });

  it("recognises a new token candidate", () => {
    const engine = new TokenDiscovery();

    const result = engine.processToken({
      address: "TEST_TOKEN_123",
      launchTime: Date.now() - 60000,
      liquidityUSD: 20000,
      volume5mUSD: 5000
    });

    expect(result.status).toBe("NEW_TOKEN_CANDIDATE");
  });
});
