const CONFIG = {
  name: "DEEJARH AI",
  network: "solana-mainnet",
  mode: "PAPER_TRADING",
  liveTrading: false,

  risk: {
    maxTradeRiskPercent: 1,
    maxDailyLossPercent: 3,
    maxOpenPositions: 10,
    maxPortfolioExposurePercent: 20
  },

  fees: {
    // Paper-only taker fee charged on both entries and exits.
    paperTradingFeePercent: 0.25
  },

  marketData: {
    // Snapshots older than this are STALE and may not open new paper positions.
    maxAgeMs: 60000
  },

  // Phase 3: smart-money discovery and copy investigation. Paper only.
  smartMoney: {
    // Free-tier wallet provider: keep the tracked set small and the polling
    // interval conservative. See AGENTS.md for the credit arithmetic.
    maxWallets: 5,
    pollIntervalMs: 60000,
    hotPollIntervalMs: 30000,
    hotWindowMs: 15 * 60000,
    // Signatures fetched per wallet when it is first added (history backfill).
    backfillSignatures: 200,
    // A copy entry is refused when DEEJARH is this late behind the trader.
    maxEntryLagSeconds: 90,
    maxEntryDriftPercent: 25,
    // Estimated round-trip cost (fees + slippage) allowed for a copy entry.
    maxEstimatedRoundTripCostPercent: 8,
    // Share of paper capital per position; stays inside risk.maxTradeRiskPercent.
    allocationPercent: 1,
    tokenCooldownMs: 10 * 60000,
    minTop10HolderPercent: 55,
    minHolderCount: 20,
    // Ranking floor for a wallet to be followed at all.
    minTraderScore: 55,
    minTraderConfidence: 0.6,
    discoveryIntervalMs: 30 * 60000,
    discoverySignatures: 10,
    maxCandidatesPerCycle: 3
  },

  credits: {
    // Helius Free is 1,000,000 credits/month; stay at half of it so a busy
    // month of polling can never exhaust the plan.
    monthlyBudget: 500000,
    standardRpcCall: 1
  },

  safety: {
    minimumLiquidityUSD: 10000,
    blockHighRiskTokens: true,
    preventDuplicatePositions: true,
    emergencyStop: true
  }
};

export default CONFIG;
