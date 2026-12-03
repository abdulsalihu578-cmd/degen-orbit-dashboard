import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  pairToToken,
  pickBestPair,
  summarizeMarket,
  tokensFromPairs,
  type DexPair,
} from "@/lib/market-data/dexscreener";
import { parseMintAccount } from "@/lib/market-data/solana-rpc";
import { cached, resetMarketDataState, takeRateToken } from "@/lib/market-data/http";
import { loadLiveMarket } from "@/lib/market-data/server";
import { assessRugRisk } from "@/lib/rug-risk";
import { tokens } from "@/lib/mock-data";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const SOL = "So11111111111111111111111111111111111111112";

const pair = (overrides: Partial<DexPair> = {}): DexPair => ({
  chainId: "solana",
  dexId: "raydium",
  url: "https://dexscreener.com/solana/pair",
  baseToken: { address: BONK, name: "Bonk", symbol: "BONK" },
  quoteToken: { address: SOL, symbol: "SOL" },
  priceUsd: "0.00000215",
  priceChange: { h24: -2.1 },
  volume: { h24: 2_142_340 },
  liquidity: { usd: 214_622 },
  marketCap: 189_453_537,
  pairCreatedAt: Date.now() - 3_600_000 * 10,
  ...overrides,
});

describe("DexScreener pair mapping", () => {
  it("maps live market fields and leaves unprovided data unverified", () => {
    const token = pairToToken(pair());
    expect(token).not.toBeNull();
    if (!token) return;
    expect(token.source).toBe("LIVE");
    expect(token.address).toBe(BONK);
    expect(token.symbol).toBe("BONK");
    expect(token.price).toBeCloseTo(0.00000215);
    expect(token.change24h).toBe(-2.1);
    expect(token.volume24h).toBe(2_142_340);
    expect(token.liquidity).toBe(214_622);
    expect(token.mcap).toBe(189_453_537);
    expect(token.holders).toBeNull();
    expect(token.aiScore).toBeNull();
    expect(token.risk).toBe("Unverified");
    expect(token.signal).toBe("Unverified");
    expect(token.ageHours).toBeGreaterThan(9);
  });

  it("rejects pairs without a usable price", () => {
    const missingPrice = { ...pair() };
    delete missingPrice.priceUsd;
    expect(pairToToken(pair({ priceUsd: "0" }))).toBeNull();
    expect(pairToToken(missingPrice)).toBeNull();
    expect(pairToToken(pair({ baseToken: { address: BONK } }))).toBeNull();
  });

  it("falls back to fully diluted valuation when market cap is missing", () => {
    const missingMcap = { ...pair(), fdv: 123 };
    delete missingMcap.marketCap;
    expect(pairToToken(missingMcap)?.mcap).toBe(123);
  });

  it("picks the deepest pair", () => {
    const low = pair({ liquidity: { usd: 10 } });
    const high = pair({ liquidity: { usd: 1_000 } });
    expect(pickBestPair([low, high])).toBe(high);
    expect(pickBestPair([])).toBeUndefined();
  });

  it("dedupes tokens by mint, keeps the deepest pair and ignores other chains", () => {
    const shallow = pair({ liquidity: { usd: 1 } });
    const deep = pair({ liquidity: { usd: 999_999 } });
    const otherChain = pair({ chainId: "ethereum", baseToken: { address: WIF, symbol: "WIF" } });
    const mapped = tokensFromPairs([shallow, deep, otherChain]);
    expect(mapped).toHaveLength(1);
    expect(mapped[0]?.address).toBe(BONK);
    expect(mapped[0]?.liquidity).toBe(999_999);
  });

  it("summarises tracked market data with breadth", () => {
    const up = pairToToken(pair({ priceChange: { h24: 5 } }));
    const down = pairToToken(
      pair({
        baseToken: { address: WIF, symbol: "WIF" },
        priceChange: { h24: -1 },
        marketCap: 100,
        volume: { h24: 50 },
      }),
    );
    if (!up || !down) throw new Error("fixture mapping failed");
    const summary = summarizeMarket([up, down], 150, 2);
    expect(summary.trackedCount).toBe(2);
    expect(summary.trackedVolume24h).toBe(2_142_390);
    expect(summary.trackedMcap).toBe(189_453_637);
    expect(summary.breadth).toBe(50);
    expect(summary.solPrice).toBe(150);
    expect(summary.solChange).toBe(2);
  });
});

describe("Solana mint account parsing", () => {
  const mintValue = {
    data: {
      parsed: {
        type: "mint",
        info: {
          decimals: 5,
          freezeAuthority: null,
          isInitialized: true,
          mintAuthority: null,
          supply: "8799426392128732950",
        },
        program: "spl-token",
        space: 82,
      },
      executable: false,
      lamports: 1092343898134,
      owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      space: 82,
    },
  };

  it("reads decimals, supply and revoked authorities", () => {
    expect(parseMintAccount(BONK, mintValue)).toEqual({
      address: BONK,
      decimals: 5,
      supply: "8799426392128732950",
      mintAuthority: null,
      freezeAuthority: null,
      isInitialized: true,
    });
  });

  it("returns null when the account is not a parsed mint", () => {
    expect(parseMintAccount(BONK, null)).toBeNull();
    expect(parseMintAccount(BONK, { data: { parsed: { type: "account" } } })).toBeNull();
  });
});

describe("market data cache", () => {
  beforeEach(() => {
    resetMarketDataState();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T00:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("serves a cached value inside the TTL and reloads after it", async () => {
    let calls = 0;
    const load = async () => {
      calls += 1;
      return calls;
    };
    expect(await cached("ttl", 1_000, load)).toBe(1);
    vi.advanceTimersByTime(500);
    expect(await cached("ttl", 1_000, load)).toBe(1);
    expect(calls).toBe(1);
    vi.advanceTimersByTime(600);
    expect(await cached("ttl", 1_000, load)).toBe(2);
  });

  it("reuses the stale value when a refresh fails", async () => {
    let calls = 0;
    const load = async () => {
      calls += 1;
      if (calls === 1) return "fresh";
      throw new Error("upstream down");
    };
    expect(await cached("stale", 1_000, load)).toBe("fresh");
    vi.advanceTimersByTime(1_500);
    expect(await cached("stale", 1_000, load)).toBe("fresh");
    expect(calls).toBe(2);
  });

  it("coalesces concurrent loads for the same key", async () => {
    let calls = 0;
    const load = async () => {
      calls += 1;
      return "value";
    };
    const [a, b] = await Promise.all([cached("same", 1_000, load), cached("same", 1_000, load)]);
    expect([a, b]).toEqual(["value", "value"]);
    expect(calls).toBe(1);
  });
});

describe("rate limiting", () => {
  it("blocks requests above the window limit and resets after the window", () => {
    resetMarketDataState();
    const now = 1_000_000;
    expect(takeRateToken("dexscreener:tokens", 2, 1_000, now)).toBe(true);
    expect(takeRateToken("dexscreener:tokens", 2, 1_000, now)).toBe(true);
    expect(takeRateToken("dexscreener:tokens", 2, 1_000, now)).toBe(false);
    expect(takeRateToken("dexscreener:tokens", 2, 1_000, now + 1_000)).toBe(true);
  });
});

describe("live market fallback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns LIVE data with a market summary", async () => {
    const token = pairToToken(pair());
    if (!token) throw new Error("fixture mapping failed");
    const dataAsOf = new Date().toISOString();
    const result = await loadLiveMarket(async () => ({
      tokens: [token],
      solPrice: 150,
      solChange: 1.5,
      dataAsOf,
    }));
    expect(result.source).toBe("LIVE");
    if (result.source !== "LIVE") return;
    expect(result.tokens).toHaveLength(1);
    expect(result.market.trackedCount).toBe(1);
    expect(result.market.solPrice).toBe(150);
    expect(result.reason).toBeNull();
    expect(result.dataAsOf).toBe(dataAsOf);
    expect(result.stale).toBe(false);
  });

  it("flags a snapshot older than 60 seconds as stale", async () => {
    const token = pairToToken(pair());
    if (!token) throw new Error("fixture mapping failed");
    const result = await loadLiveMarket(async () => ({
      tokens: [token],
      solPrice: 150,
      solChange: 1.5,
      dataAsOf: new Date(Date.now() - 61_000).toISOString(),
    }));
    expect(result.source).toBe("LIVE");
    expect(result.stale).toBe(true);
  });

  it("falls back to DEMO when the upstream request throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadLiveMarket(async () => {
      throw new Error("DexScreener down");
    });
    expect(result.source).toBe("DEMO");
    expect(result.tokens).toEqual([]);
    expect(result.market).toBeNull();
    expect(result.reason).toContain("DexScreener down");
  });

  it("falls back to DEMO when no pairs come back", async () => {
    const result = await loadLiveMarket(async () => ({
      tokens: [],
      solPrice: null,
      solChange: null,
      dataAsOf: new Date().toISOString(),
    }));
    expect(result.source).toBe("DEMO");
    expect(result.reason).toContain("No live Solana pairs");
  });
});

describe("risk stays unverified for live tokens", () => {
  it("never applies demo risk samples to live tokens", () => {
    const token = pairToToken(pair());
    if (!token) throw new Error("fixture mapping failed");
    const report = assessRugRisk(token);
    expect(report.unverified).toBe(true);
    expect(report.checks).toHaveLength(0);
    expect(report.rating).toBe("YELLOW");
  });

  it("keeps the demo risk samples unchanged", () => {
    const bonk = tokens.find((token) => token.symbol === "BONK");
    if (!bonk) throw new Error("Missing BONK fixture");
    const report = assessRugRisk(bonk);
    expect(report.unverified).toBe(false);
    expect(report.rating).toBe("GREEN");
    expect(report.checks).toHaveLength(5);
  });
});
