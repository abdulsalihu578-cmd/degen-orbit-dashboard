// Server-only orchestration for Phase 1 market data.
// Every failure degrades to DEMO: the UI keeps its existing sample data.

import type { Token } from "@/lib/mock-data";
import {
  fetchLiveSnapshot,
  fetchTokenByAddress,
  summarizeMarket,
  type LiveSnapshot,
  type MarketSummary,
} from "./dexscreener";
import { assessFreshness } from "./freshness";
import { fetchMintInfo, type MintInfo } from "./solana-rpc";

export type { MarketSummary, MintInfo };

export type LiveMarketResult =
  | {
      source: "LIVE";
      tokens: Token[];
      market: MarketSummary;
      updatedAt: string;
      // Real upstream fetch time and whether it is older than the 60s limit.
      dataAsOf: string;
      stale: boolean;
      reason: null;
    }
  | {
      source: "DEMO";
      tokens: [];
      market: null;
      updatedAt: string;
      dataAsOf: null;
      stale: true;
      reason: string;
    };

export type TokenDetailResult = {
  source: "LIVE" | "DEMO";
  token: Token | null;
  mint: MintInfo | null;
  updatedAt: string;
  reason: string | null;
};

function describe(error: unknown): string {
  return error instanceof Error ? error.message : "Market data unavailable.";
}

export async function loadLiveMarket(
  load: () => Promise<LiveSnapshot> = fetchLiveSnapshot,
): Promise<LiveMarketResult> {
  const updatedAt = new Date().toISOString();
  try {
    const snapshot = await load();
    if (snapshot.tokens.length === 0) {
      return {
        source: "DEMO",
        tokens: [],
        market: null,
        updatedAt,
        dataAsOf: null,
        stale: true,
        reason: "No live Solana pairs returned.",
      };
    }
    return {
      source: "LIVE",
      tokens: snapshot.tokens,
      market: summarizeMarket(snapshot.tokens, snapshot.solPrice, snapshot.solChange),
      updatedAt,
      dataAsOf: snapshot.dataAsOf,
      stale: !assessFreshness(snapshot.dataAsOf, Date.parse(updatedAt)).fresh,
      reason: null,
    };
  } catch (error) {
    console.error("[market-data] live market unavailable, using demo data:", error);
    return {
      source: "DEMO",
      tokens: [],
      market: null,
      updatedAt,
      dataAsOf: null,
      stale: true,
      reason: describe(error),
    };
  }
}

export async function loadTokenDetail(address: string): Promise<TokenDetailResult> {
  const updatedAt = new Date().toISOString();
  const [market, mint] = await Promise.allSettled([
    fetchTokenByAddress(address),
    fetchMintInfo(address),
  ]);
  const token = market.status === "fulfilled" ? market.value : null;
  const mintInfo = mint.status === "fulfilled" ? mint.value : null;
  const reason = market.status === "rejected" ? describe(market.reason) : null;
  return { source: token ? "LIVE" : "DEMO", token, mint: mintInfo, updatedAt, reason };
}
