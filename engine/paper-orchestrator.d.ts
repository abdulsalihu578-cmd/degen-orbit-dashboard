export type EngineTickRisk = { verified: boolean; unverified: string[] };

export type EngineTick = {
  tokenAddress: string | null;
  symbol: string | null;
  priceUSD: number;
  liquidityUSD: number;
  volume24hUSD: number;
  marketCapUSD: number;
  priceChange5m: number | null;
  priceChange1h: number | null;
  holderCount: number | null;
  top10HolderPercent: number | null;
  developerHoldingPercent: number | null;
  liquidityLocked: boolean | null;
  source: "LIVE" | "DEMO";
  risk: EngineTickRisk;
};

export type EngineFeed = {
  source: "LIVE" | "DEMO";
  dataAsOf: string | null;
  tokens: EngineTick[];
  staleReason?: string | null;
};

export type Freshness = {
  state: "FRESH" | "STALE" | "UNKNOWN";
  fresh: boolean;
  ageMs: number | null;
  maxAgeMs: number;
  reason: string | null;
};

export type EngineDecision = {
  tokenAddress: string | null;
  symbol: string | null;
  freshness: string;
  signal: string;
  approved: boolean;
  opened: boolean;
  reason: string;
  unverifiedFields: string[];
  ageMs?: number | null;
  amountUSD?: number;
  positionId?: number;
  warnings?: string[];
  reasons?: string[];
  detail?: string;
};

export type PortfolioSummary = {
  cash: number;
  openPositions: number;
  openValue: number;
  investedValue: number;
  unrealizedPnL: number;
  realizedPnL: number;
  feesPaidUSD: number;
  totalEquity: number;
};

export type EngineCycleResult = {
  mode: "PAPER_TRADING";
  liveTrading: false;
  source: "LIVE" | "DEMO";
  dataAsOf: string | null;
  freshness: Freshness;
  stale: boolean;
  staleReason: string | null;
  processed: number;
  opened: number;
  blocked: number;
  decisions: EngineDecision[];
  portfolio: PortfolioSummary;
};

export class PaperTradingEngine {
  constructor(options?: { startingCapital?: number });
  assertPaperOnly(): void;
  runCycle(
    feed: EngineFeed,
    options?: { now?: number; tradeAmountUSD?: number },
  ): EngineCycleResult;
}

export function assessFreshness(
  dataAsOf: string | number | null | undefined,
  now?: number,
  maxAgeMs?: number,
): Freshness;
