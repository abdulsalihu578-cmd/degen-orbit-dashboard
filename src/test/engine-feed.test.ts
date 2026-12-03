import { describe, expect, it } from "vitest";
import {
  PaperTradingEngine,
  assessFreshness,
} from "../../engine/paper-orchestrator.js";
import { toEngineTick } from "../../engine/market-feed-adapter.js";
import { buildMarketFeed } from "@/lib/market-data/feed";
import { PriceHistory } from "@/lib/market-data/price-history";
import type { LiveMarketResult } from "@/lib/market-data/server";

const NOW = Date.parse("2026-12-03T20:00:00.000Z");
const iso = (at: number) => new Date(at).toISOString();

// Observations a real data source would have to supply explicitly. Live
// DexScreener data never carries these, so nothing here is fabricated at runtime.
const observed = {
  priceChange5m: 2.5,
  priceChange1h: 6,
  holderCount: 500,
  top10HolderPercent: 20,
  developerHoldingPercent: 2,
  liquidityLocked: true,
};

const liveToken = (address: string, overrides: Record<string, unknown> = {}) => ({
  address,
  symbol: address.slice(0, 4).toUpperCase(),
  name: address,
  price: 1,
  change24h: 5,
  volume24h: 50_000,
  liquidity: 50_000,
  mcap: 500_000,
  holders: null,
  ageHours: 5,
  aiScore: null,
  risk: "Unverified" as const,
  signal: "Unverified" as const,
  source: "LIVE" as const,
  ...overrides,
});

const tick = (address: string, overrides: Record<string, unknown> = {}) =>
  toEngineTick(liveToken(address, overrides), observed);

const liveResult = (
  tokens: ReturnType<typeof liveToken>[],
  dataAsOf: string,
): LiveMarketResult =>
  ({
    source: "LIVE",
    tokens,
    market: {
      solPrice: 100,
      solChange: 1,
      trackedMcap: 0,
      trackedVolume24h: 0,
      trackedCount: tokens.length,
      breadth: 100,
    },
    updatedAt: iso(NOW),
    dataAsOf,
    stale: false,
    reason: null,
  }) as unknown as LiveMarketResult;

const demoResult = (): LiveMarketResult =>
  ({
    source: "DEMO",
    tokens: [],
    market: null,
    updatedAt: iso(NOW),
    dataAsOf: null,
    stale: true,
    reason: "DexScreener down",
  }) as LiveMarketResult;

const newEngine = () => new PaperTradingEngine({ startingCapital: 1000 });

describe("market feed freshness", () => {
  it("treats 60s as fresh and 61s as stale", () => {
    expect(assessFreshness(iso(NOW - 60_000), NOW).fresh).toBe(true);
    expect(assessFreshness(iso(NOW - 60_000), NOW).state).toBe("FRESH");
    expect(assessFreshness(iso(NOW - 60_001), NOW).fresh).toBe(false);
    expect(assessFreshness(iso(NOW - 60_001), NOW).state).toBe("STALE");
    expect(assessFreshness(null, NOW).state).toBe("UNKNOWN");
  });

  it("marks the feed stale when the snapshot is old", () => {
    const feed = buildMarketFeed(liveResult([liveToken("MintOld")], iso(NOW - 90_000)), {
      now: NOW,
      history: new PriceHistory(),
    });
    expect(feed.stale).toBe(true);
    expect(feed.ageMs).toBe(90_000);
    expect(feed.staleReason).toContain("90s old");
  });

  it("keeps demo tokens away from the engine", () => {
    const feed = buildMarketFeed(demoResult(), { now: NOW, history: new PriceHistory() });
    expect(feed.source).toBe("DEMO");
    expect(feed.stale).toBe(true);
    expect(feed.tokens).toHaveLength(0);
  });

  it("never invents holder, developer or lock data", () => {
    const feed = buildMarketFeed(liveResult([liveToken("MintPlain")], iso(NOW)), {
      now: NOW,
      history: new PriceHistory(),
    });
    const only = feed.tokens[0];
    if (!only) throw new Error("expected a tick");
    expect(only.holderCount).toBeNull();
    expect(only.top10HolderPercent).toBeNull();
    expect(only.developerHoldingPercent).toBeNull();
    expect(only.liquidityLocked).toBeNull();
    expect(only.risk.verified).toBe(false);
    expect(only.risk.unverified).toContain("holderCount");
  });

  it("measures short-window price change from observed snapshots", () => {
    const history = new PriceHistory();
    buildMarketFeed(liveResult([liveToken("MintTrend", { price: 1 })], iso(NOW - 300_000)), {
      now: NOW - 300_000,
      history,
    });
    const feed = buildMarketFeed(liveResult([liveToken("MintTrend", { price: 1.1 })], iso(NOW)), {
      now: NOW,
      history,
    });
    expect(feed.tokens[0]?.priceChange5m).toBeCloseTo(10, 6);
    expect(feed.tokens[0]?.priceChange1h).toBeNull();
  });
});

describe("paper engine cycle", () => {
  it("opens a paper position on fresh, verified data", () => {
    const engine = newEngine();
    const result = engine.runCycle(
      { source: "LIVE", dataAsOf: iso(NOW), tokens: [tick("MintFresh")] },
      { now: NOW },
    );

    expect(result.mode).toBe("PAPER_TRADING");
    expect(result.liveTrading).toBe(false);
    expect(result.stale).toBe(false);
    expect(result.processed).toBe(1);
    expect(result.opened).toBe(1);
    expect(result.decisions[0]?.reason).toBe("OPENED");
    expect(result.decisions[0]?.amountUSD).toBeCloseTo(10, 6); // 1% of 1000
    expect(result.portfolio.openPositions).toBe(1);
    expect(result.portfolio.cash).toBeLessThan(1000);
    expect(result.portfolio.feesPaidUSD).toBeGreaterThan(0);
  });

  it("blocks new entries on stale data", () => {
    const engine = newEngine();
    const result = engine.runCycle(
      { source: "LIVE", dataAsOf: iso(NOW - 61_000), tokens: [tick("MintStale")] },
      { now: NOW },
    );

    expect(result.stale).toBe(true);
    expect(result.opened).toBe(0);
    expect(result.decisions[0]?.reason).toBe("STALE_DATA");
    expect(result.portfolio.openPositions).toBe(0);
    expect(result.portfolio.cash).toBe(1000);
  });

  it("never exits an existing position because data went stale", () => {
    const engine = newEngine();
    engine.runCycle(
      { source: "LIVE", dataAsOf: iso(NOW), tokens: [tick("MintHeld")] },
      { now: NOW },
    );
    const afterStale = engine.runCycle(
      { source: "LIVE", dataAsOf: iso(NOW - 300_000), tokens: [tick("MintHeld")] },
      { now: NOW },
    );

    expect(afterStale.opened).toBe(0);
    expect(afterStale.decisions[0]?.reason).toBe("STALE_DATA");
    expect(afterStale.portfolio.openPositions).toBe(1);
  });

  it("opens nothing when the upstream feed fails", () => {
    const engine = newEngine();
    const feed = buildMarketFeed(demoResult(), { now: NOW, history: new PriceHistory() });
    const result = engine.runCycle(feed, { now: NOW });

    expect(result.source).toBe("DEMO");
    expect(result.stale).toBe(true);
    expect(result.staleReason).toBe("DexScreener down");
    expect(result.processed).toBe(0);
    expect(result.opened).toBe(0);
    expect(result.portfolio.openPositions).toBe(0);
  });

  it("keeps live tokens without verified risk out of paper trading", () => {
    const engine = newEngine();
    const feed = buildMarketFeed(liveResult([liveToken("MintUnverified")], iso(NOW)), {
      now: NOW,
      history: new PriceHistory(),
    });
    const result = engine.runCycle(feed, { now: NOW });

    expect(result.opened).toBe(0);
    expect(result.decisions[0]?.reason).toBe("UNVERIFIED_RISK");
    expect(result.portfolio.openPositions).toBe(0);
  });

  it("processes several tokens in one cycle without duplicates", () => {
    const engine = newEngine();
    const feed = {
      source: "LIVE" as const,
      dataAsOf: iso(NOW),
      tokens: [
        tick("MintOne"),
        tick("MintTwo"),
        tick("MintThin", { liquidity: 5_000 }),
      ],
    };

    const first = engine.runCycle(feed, { now: NOW });
    expect(first.processed).toBe(3);
    expect(first.opened).toBe(2);
    expect(first.blocked).toBe(1);
    // Thin liquidity is rejected by the signal engine before it reaches sizing.
    expect(first.decisions.find((d) => d.tokenAddress === "MintThin")?.reason).toBe("SIGNAL_BLOCK");

    const second = engine.runCycle(feed, { now: NOW });
    expect(second.processed).toBe(3);
    expect(second.opened).toBe(0);
    expect(second.decisions.find((d) => d.tokenAddress === "MintOne")?.reason).toBe("DUPLICATE_POSITION");
    expect(second.decisions.find((d) => d.tokenAddress === "MintTwo")?.reason).toBe("DUPLICATE_POSITION");
    expect(second.portfolio.openPositions).toBe(2);
  });
});
