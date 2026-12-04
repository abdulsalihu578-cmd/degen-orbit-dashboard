// Shared Phase 3 shapes. Client-safe: types only, no server code.

export type SwapSide = "BUY" | "SELL";

// One observed swap by a tracked wallet, normalised from an on-chain
// transaction. `priceSolPerToken` is the only price used for P&L, so a missing
// USD feed can never invent a performance number.
export type TraderTrade = {
  wallet: string;
  mint: string;
  side: SwapSide;
  signature: string;
  slot: number;
  blockTime: number;
  tokenAmount: number;
  solAmount: number;
  priceSolPerToken: number;
  feeLamports: number | null;
  fullExit: boolean;
};

export type ClosedTrade = {
  mint: string;
  pnlSol: number;
  returnPercent: number;
  closedAt: number;
  holdMs: number | null;
};

export type WalletPosition = {
  qty: number;
  costSol: number;
  firstBuyAt: number;
  lastBuyAt: number;
};

export type WalletBook = {
  wallet: string;
  positions: Record<string, WalletPosition>;
  closed: ClosedTrade[];
  // Most recent observed swaps, kept for wash-trading / cluster heuristics.
  recent: TraderTrade[];
  unmatchedSells: number;
  lastPolledAt: number | null;
  degraded: boolean;
  lastError: string | null;
};

export type WatchEntry = {
  address: string;
  label: string | null;
  source: "MANUAL" | "DISCOVERED";
  addedAt: number;
};

export type TraderView = {
  address: string;
  label: string | null;
  source: "MANUAL" | "DISCOVERED";
  status: "EVALUATED" | "INSUFFICIENT_DATA";
  score: number | null;
  grade: string | null;
  confidence: number;
  metrics: {
    trades: number;
    distinctMints: number;
    historyDays: number;
    winRate: number | null;
    medianReturnPercent: number | null;
    profitFactor: number | null;
    maxDrawdownPercent: number | null;
    bestTradeShare: number | null;
    consistencyPercent?: number | null;
  };
  exclusions: string[];
  suspected: boolean;
  suspicionConfidence: number;
  suspicionSignals: string[];
  lastTradeAt: number | null;
};

export type TradeView = {
  wallet: string;
  label: string | null;
  mint: string;
  symbol: string | null;
  side: SwapSide;
  signature: string;
  blockTime: number;
  tokenAmount: number;
  solAmount: number;
  priceSolPerToken: number;
  usdValue: number | null;
};

export type GateView = { code: string; passed: boolean; detail: string | null };

export type OpportunityView = {
  at: number;
  wallet: string | null;
  walletLabel: string | null;
  mint: string;
  symbol: string | null;
  side: string | null;
  signature: string | null;
  action: string;
  reasons: string[];
  gates: GateView[];
  amountUSD: number | null;
  signal: string | null;
  riskScore: number | null;
  safetyBlockers: string[];
  unverified: string[];
  entry: {
    lagSeconds: number | null;
    driftPercent: number | null;
    slippageEstimatePercent: number | null;
    roundTripCostPercent: number | null;
  } | null;
  traderScore: number | null;
  traderGrade: string | null;
  opened: boolean;
  closed: boolean;
  exitReason: string | null;
  profitLossUSD: number | null;
};

export type PerformanceView = {
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  netPnlUsd: number | null;
  profitFactor: number | null;
  averageReturnPercent: number | null;
  medianReturnPercent: number | null;
  averageEntryDelayMs: number | null;
  averageEntryDriftPercent: number | null;
  copyFidelityPercent: number | null;
  fidelitySamples: number;
  maxDrawdownUsd: number | null;
  maxDrawdownPercent: number | null;
  equityUsd: number | null;
  byTrader: {
    address: string;
    trades: number;
    netPnlUsd: number | null;
    averageReturnPercent: number | null;
    winRate: number | null;
  }[];
};

export type CreditView = {
  used: number;
  budget: number;
  remaining: number;
  monthlyEstimate: number;
  breakdown: { label: string; credits: number }[];
};

export type SmartMoneySnapshot = {
  source: "LIVE" | "DEMO";
  updatedAt: string;
  reason: string | null;
  mode: "PAPER_TRADING";
  liveTrading: false;
  paperStartingCapital: number;
  watchlist: WatchEntry[];
  maxWallets: number;
  traders: TraderView[];
  trades: TradeView[];
  opportunities: OpportunityView[];
  performance: PerformanceView;
  portfolio: {
    cash: number;
    openPositions: number;
    totalEquity: number;
    realizedPnL: number;
    unrealizedPnL: number;
    positions: {
      token: string;
      amountUSD: number;
      entryPrice: number;
      currentPrice: number;
      sourceWallet: string | null;
      openedAt: number | null;
    }[];
  };
  credits: CreditView;
  provider: { name: string; configured: boolean };
  nextPollAt: string | null;
};
