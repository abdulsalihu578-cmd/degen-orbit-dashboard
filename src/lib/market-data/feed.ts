// Server-only feed: the same live snapshot the dashboard renders, mapped into
// the paper-trading engine's tick shape. Demo data never reaches the engine.

import { toEngineTick } from "../../../engine/market-feed-adapter.js";
import type { EngineTick } from "../../../engine/paper-orchestrator.js";
import { assessFreshness } from "./freshness";
import { PriceHistory } from "./price-history";
import { loadLiveMarket, type LiveMarketResult } from "./server";

const history = new PriceHistory();

export type MarketFeed = {
  source: "LIVE" | "DEMO";
  dataAsOf: string | null;
  ageMs: number | null;
  stale: boolean;
  staleReason: string | null;
  tokens: EngineTick[];
};

export function buildMarketFeed(
  result: LiveMarketResult,
  options: { now?: number; history?: PriceHistory } = {},
): MarketFeed {
  const now = options.now ?? Date.now();
  const prices = options.history ?? history;
  const live = result.source === "LIVE";
  const tokens: EngineTick[] = [];

  if (live) {
    for (const token of result.tokens) {
      if (!token.address) continue;
      const priceChange5m = prices.change(token.address, 5 * 60_000, token.price, now);
      const priceChange1h = prices.change(token.address, 60 * 60_000, token.price, now);
      prices.record(token.address, token.price, now);
      tokens.push(toEngineTick(token, { priceChange5m, priceChange1h }));
    }
  }

  const freshness = assessFreshness(result.dataAsOf, now);
  const stale = !live || !freshness.fresh;

  return {
    source: live ? "LIVE" : "DEMO",
    dataAsOf: result.dataAsOf,
    ageMs: freshness.ageMs,
    stale,
    staleReason: stale
      ? (!live ? result.reason ?? "Live market data unavailable." : freshness.reason)
      : null,
    tokens,
  };
}

export async function loadMarketFeed(): Promise<MarketFeed> {
  return buildMarketFeed(await loadLiveMarket());
}
