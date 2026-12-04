// Server-only DexScreener adapter for live Solana token market data.
// DexScreener exposes price, liquidity, 24h volume and market cap only — never
// holder counts or liquidity-lock status, so those stay unverified on the token.

import type { Token } from "@/lib/mock-data";
import { cached, cachedEntry, fetchJson, isSolanaAddress, readServerEnv } from "./http";

export const SOL_MINT = "So11111111111111111111111111111111111111112";

// Well-known Solana mints keep the scanner populated with liquid markets.
// Every displayed value still comes from DexScreener at request time.
const WATCHLIST = [
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", // BONK
  "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", // WIF
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
  "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", // POPCAT
  "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump", // PNUT
  "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", // TRUMP
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
  "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", // RAY
  SOL_MINT,
];

const TTL_MS = 30_000;
const MAX_TOKENS = 30;

export type DexPair = {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { address?: string; symbol?: string };
  priceUsd?: string;
  priceChange?: { m5?: number; h1?: number; m24?: number; h24?: number };
  volume?: { h24?: number };
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
  pairCreatedAt?: number;
};

export type LiveSnapshot = {
  tokens: Token[];
  solPrice: number | null;
  solChange: number | null;
  // When the upstream data was actually fetched (oldest part of the snapshot),
  // so consumers can tell fresh data from a reused stale cache entry.
  dataAsOf: string;
};

export type MarketSummary = {
  solPrice: number | null;
  solChange: number | null;
  trackedMcap: number;
  trackedVolume24h: number;
  trackedCount: number;
  breadth: number;
};

function dexBase(): string {
  return readServerEnv("DEXSCREENER_API_URL")?.replace(/\/$/, "") || "https://api.dexscreener.com";
}

export function pickBestPair(pairs: DexPair[]): DexPair | undefined {
  return pairs.reduce<DexPair | undefined>((best, pair) => {
    if (!best) return pair;
    return (pair.liquidity?.usd ?? 0) > (best.liquidity?.usd ?? 0) ? pair : best;
  }, undefined);
}

export function pairToToken(pair: DexPair): Token | null {
  const address = pair.baseToken?.address;
  const symbol = pair.baseToken?.symbol;
  const price = Number(pair.priceUsd);
  if (!address || !symbol || !Number.isFinite(price) || price <= 0) return null;
  const ageHours =
    typeof pair.pairCreatedAt === "number"
      ? Math.max(0, (Date.now() - pair.pairCreatedAt) / 3_600_000)
      : null;
  return {
    address,
    symbol,
    name: pair.baseToken?.name || symbol,
    price,
    change24h: pair.priceChange?.h24 ?? 0,
    change5m: typeof pair.priceChange?.m5 === "number" ? pair.priceChange.m5 : null,
    change1h: typeof pair.priceChange?.h1 === "number" ? pair.priceChange.h1 : null,
    volume24h: pair.volume?.h24 ?? 0,
    liquidity: pair.liquidity?.usd ?? 0,
    mcap: pair.marketCap ?? pair.fdv ?? 0,
    // Live sources provide no holder count, AI score or risk observations.
    holders: null,
    ageHours,
    aiScore: null,
    risk: "Unverified",
    signal: "Unverified",
    source: "LIVE",
    ...(pair.dexId ? { dex: pair.dexId } : {}),
    ...(pair.url ? { pairUrl: pair.url } : {}),
  };
}

export function tokensFromPairs(pairs: DexPair[]): Token[] {
  const best = new Map<string, DexPair>();
  for (const pair of pairs) {
    if (pair.chainId && pair.chainId !== "solana") continue;
    const address = pair.baseToken?.address;
    if (!address) continue;
    const current = best.get(address);
    if (!current || (pair.liquidity?.usd ?? 0) > (current.liquidity?.usd ?? 0))
      best.set(address, pair);
  }
  return [...best.values()].map(pairToToken).filter((token): token is Token => token !== null);
}

export function summarizeMarket(
  tokens: Token[],
  solPrice: number | null,
  solChange: number | null,
): MarketSummary {
  const up = tokens.filter((token) => token.change24h > 0).length;
  return {
    solPrice,
    solChange,
    trackedMcap: tokens.reduce((sum, token) => sum + token.mcap, 0),
    trackedVolume24h: tokens.reduce((sum, token) => sum + token.volume24h, 0),
    trackedCount: tokens.length,
    breadth: tokens.length === 0 ? 0 : Math.round((up / tokens.length) * 100),
  };
}

async function fetchPairs(addresses: string[]): Promise<DexPair[]> {
  if (addresses.length === 0) return [];
  const data = await fetchJson<DexPair[] | { pairs?: DexPair[] }>(
    `${dexBase()}/tokens/v1/solana/${addresses.join(",")}`,
    { key: "dexscreener:tokens", limit: 240, windowMs: 60_000 },
  );
  return Array.isArray(data) ? data : (data.pairs ?? []);
}

async function fetchLatestSolanaAddresses(): Promise<string[]> {
  const profiles = await fetchJson<{ chainId?: string; tokenAddress?: string }[]>(
    `${dexBase()}/token-profiles/latest/v1`,
    { key: "dexscreener:profiles", limit: 50, windowMs: 60_000 },
  );
  const seen = new Set<string>();
  const addresses: string[] = [];
  for (const profile of profiles) {
    const address = profile.tokenAddress;
    if (profile.chainId !== "solana" || !address || seen.has(address)) continue;
    seen.add(address);
    addresses.push(address);
    if (addresses.length === 24) break;
  }
  return addresses;
}

export async function fetchLiveSnapshot(): Promise<LiveSnapshot> {
  const [profiles, watch] = await Promise.allSettled([
    cachedEntry("dexscreener:profiles", TTL_MS, fetchLatestSolanaAddresses),
    cachedEntry("dexscreener:watchlist", TTL_MS, () => fetchPairs(WATCHLIST)),
  ]);
  const discoveredEntry = profiles.status === "fulfilled" ? profiles.value : null;
  const watchEntry = watch.status === "fulfilled" ? watch.value : null;
  const discovered = discoveredEntry?.value ?? [];
  const watchPairs = watchEntry?.value ?? [];
  const fetchedAt: number[] = [];
  if (discoveredEntry) fetchedAt.push(discoveredEntry.storedAt);
  if (watchEntry) fetchedAt.push(watchEntry.storedAt);

  let discoveredPairs: DexPair[] = [];
  if (discovered.length > 0) {
    try {
      const batch = await cachedEntry(`dexscreener:batch:${discovered.join(",")}`, TTL_MS, () =>
        fetchPairs(discovered),
      );
      discoveredPairs = batch.value;
      fetchedAt.push(batch.storedAt);
    } catch (error) {
      console.error("[market-data] DexScreener batch lookup failed:", error);
    }
  }
  if (discoveredPairs.length === 0 && watchPairs.length === 0) {
    throw new Error("DexScreener returned no Solana pairs.");
  }

  const pairs = [...discoveredPairs, ...watchPairs];
  const solPair = pickBestPair(pairs.filter((pair) => pair.baseToken?.address === SOL_MINT));
  const tokens = tokensFromPairs(pairs)
    .filter((token) => token.address !== SOL_MINT)
    .sort((a, b) => b.volume24h - a.volume24h)
    .slice(0, MAX_TOKENS);
  const solPrice = Number(solPair?.priceUsd);
  return {
    tokens,
    solPrice: Number.isFinite(solPrice) && solPrice > 0 ? solPrice : null,
    solChange: solPair?.priceChange?.h24 ?? null,
    dataAsOf: new Date(fetchedAt.length ? Math.min(...fetchedAt) : Date.now()).toISOString(),
  };
}

export async function fetchTokenByAddress(address: string): Promise<Token | null> {
  if (!isSolanaAddress(address)) return null;
  return cached(`dexscreener:token:${address}`, TTL_MS, async () => {
    const data = await fetchJson<{ pairs?: DexPair[] }>(
      `${dexBase()}/latest/dex/tokens/${address}`,
      {
        key: "dexscreener:token",
        limit: 240,
        windowMs: 60_000,
      },
    );
    const pairs = (data.pairs ?? []).filter((pair) => pair.baseToken?.address === address);
    const best = pickBestPair(pairs);
    return best ? pairToToken(best) : null;
  });
}
