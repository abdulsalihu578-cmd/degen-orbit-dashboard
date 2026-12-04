import { describe, expect, it } from "vitest";
import CONFIG from "./config.js";
import { CopyTradingOrchestrator } from "./copy-orchestrator.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse("2026-12-04T12:00:00.000Z");
const START = NOW - 58 * DAY;

const MINT = "mint1";
const WALLET = "wallet1";

// 30 closed trades over ~8 weeks: a real history the scorer can evaluate.
const closedTrades = [
  ...Array.from({ length: 24 }, (_, i) => ({
    mint: `mint${i % 5}`,
    pnlSol: 0.05,
    returnPercent: 5,
    closedAt: START + i * 2 * DAY,
  })),
  ...Array.from({ length: 6 }, (_, i) => ({
    mint: `mint${i % 5}`,
    pnlSol: -0.02,
    returnPercent: -2,
    closedAt: START + (24 + i) * 2 * DAY,
  })),
];

const traders = [{ address: WALLET, label: "Test Trader", closedTrades }];
const washByWallet = {
  [WALLET]: { suspected: false, confidence: 0, signals: [], trades: 0, roundTrips: 0 },
};

const investigation = {
  mint: MINT,
  symbol: "TEST",
  fresh: true,
  freshReason: null,
  ageMs: 2000,
  safety: { ok: true, riskScore: 10, blockers: [], unverified: [], warnings: [] },
  entry: {
    lagSeconds: 10,
    driftPercent: 2,
    slippageEstimatePercent: 1,
    roundTripCostPercent: 3,
    traderPriceSolPerToken: 0.001,
  },
  tick: {
    tokenAddress: MINT,
    symbol: "TEST",
    priceUSD: 1,
    liquidityUSD: 50000,
    volume24hUSD: 50000,
    marketCapUSD: 500000,
    priceChange5m: 2,
    priceChange1h: 5,
  },
};

const investigations = { [MINT]: investigation };

const buyEvent = {
  wallet: WALLET,
  mint: MINT,
  symbol: "TEST",
  side: "BUY",
  signature: "sig-buy",
  blockTime: NOW - 10000,
  tokenAmount: 1000,
  solAmount: 1,
  priceSolPerToken: 0.001,
};

const sellEvent = {
  wallet: WALLET,
  mint: MINT,
  symbol: "TEST",
  side: "SELL",
  signature: "sig-sell",
  blockTime: NOW,
  tokenAmount: 1000,
  solAmount: 1,
  priceSolPerToken: 0.001,
  fullExit: true,
};

const make = () => new CopyTradingOrchestrator({ startingCapital: 1000 });
const run = (engine, extra = {}) => engine.runCycle({ now: NOW, traders, washByWallet, ...extra });

describe("CopyTradingOrchestrator", () => {
  it("is paper-only and says so", () => {
    expect(CONFIG.mode).toBe("PAPER_TRADING");
    expect(CONFIG.liveTrading).toBe(false);

    const result = run(make());
    expect(result.mode).toBe("PAPER_TRADING");
    expect(result.liveTrading).toBe(false);
    expect(result.portfolio.openPositions).toBe(0);
  });

  it("opens a paper position only after the full investigation passes", () => {
    const engine = make();
    const result = run(engine, {
      events: [buyEvent],
      investigations,
      markets: { [MINT]: { priceUSD: 1, liquidityUSD: 50000, liquidityChange5m: null } },
    });

    expect(result.traders[0].status).toBe("EVALUATED");
    expect(result.traders[0].score).toBeGreaterThanOrEqual(55);
    expect(result.opened).toBe(1);

    const decision = result.decisions[0];
    expect(decision.action).toBe("BUY");
    expect(decision.amountUSD).toBe(10);

    const position = result.portfolio.positions[0];
    expect(position.meta?.sourceWallet).toBe(WALLET);
    expect(position.meta?.copied).toBe(false);
    expect(position.meta?.detectionLagMs).toBe(10000);
  });

  it("refuses a duplicate position for the same token", () => {
    const engine = make();
    const first = run(engine, { events: [buyEvent], investigations });
    const second = run(engine, {
      events: [{ ...buyEvent, signature: "sig-buy-2" }],
      investigations,
    });

    expect(first.opened).toBe(1);
    expect(second.opened).toBe(0);
    expect(second.decisions[0].reasons).toContain("NO_DUPLICATE");
  });

  it("blocks a stale investigation without touching the portfolio", () => {
    const engine = make();
    const result = run(engine, {
      events: [buyEvent],
      investigations: {
        [MINT]: { ...investigation, fresh: false, freshReason: "Market data is 90s old." },
      },
    });

    expect(result.opened).toBe(0);
    expect(result.decisions[0].reasons).toContain("DATA_FRESH");
    expect(result.portfolio.openPositions).toBe(0);
  });

  it("blocks a trader who is not ranked", () => {
    const engine = make();
    const result = engine.runCycle({
      now: NOW,
      traders: [{ address: WALLET, closedTrades: closedTrades.slice(0, 5) }],
      washByWallet,
      events: [buyEvent],
      investigations,
    });

    expect(result.traders[0].status).toBe("INSUFFICIENT_DATA");
    expect(result.decisions[0].reasons).toContain("TRADER_RANKED");
    expect(result.opened).toBe(0);
  });

  it("blocks a wallet with no wash-trading assessment (fail closed)", () => {
    const engine = make();
    const result = engine.runCycle({
      now: NOW,
      traders,
      events: [buyEvent],
      investigations,
    });

    expect(result.decisions[0].reasons).toContain("TRADER_NOT_SUSPECTED");
    expect(result.opened).toBe(0);
  });

  it("closes on the take-profit exit rule, not because the trader sold", () => {
    const engine = make();
    run(engine, { events: [buyEvent], investigations });

    const result = run(engine, {
      events: [sellEvent],
      markets: {
        [MINT]: {
          priceUSD: 1.3,
          liquidityUSD: 50000,
          liquidityChange5m: 0,
          sellabilityVerified: true,
        },
      },
    });

    const decision = result.decisions[0];
    expect(decision.action).toBe("CLOSE");
    expect(decision.exitReason).toBe("Take-profit threshold reached.");
    expect(result.portfolio.openPositions).toBe(0);
    expect(result.ledger.trades).toBe(1);
    expect(result.ledger.netPnlUsd).toBeGreaterThan(0);
  });

  it("holds when a trader sells while our position is at a small loss", () => {
    const engine = make();
    run(engine, { events: [buyEvent], investigations });

    const result = run(engine, {
      events: [sellEvent],
      markets: {
        [MINT]: {
          priceUSD: 0.98,
          liquidityUSD: 50000,
          liquidityChange5m: 0,
          sellabilityVerified: true,
        },
      },
    });

    expect(result.decisions[0].action).toBe("HOLD");
    expect(result.decisions[0].reasons).toContain("TRADER_EXIT_IGNORED");
    expect(result.portfolio.openPositions).toBe(1);
  });

  it("auto-exits on a price-only stop loss when liquidity change is unknown", () => {
    const engine = make();
    run(engine, { events: [buyEvent], investigations });

    const result = run(engine, {
      events: [],
      markets: { [MINT]: { priceUSD: 0.85, liquidityUSD: 50000, liquidityChange5m: null } },
    });

    expect(result.autoClosed).toHaveLength(1);
    expect(result.autoClosed[0].exitReason).toMatch(/Stop-loss/);
    expect(result.ledger.trades).toBe(1);
    expect(result.ledger.netPnlUsd).toBeLessThan(0);
  });

  it("ignores a sell for a token it does not hold", () => {
    const result = run(make(), { events: [sellEvent] });
    expect(result.decisions[0].action).toBe("IGNORE");
    expect(result.decisions[0].reasons).toEqual(["NO_POSITION"]);
  });
});
