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

  safety: {
    minimumLiquidityUSD: 10000,
    blockHighRiskTokens: true,
    preventDuplicatePositions: true,
    emergencyStop: true
  }
};

export default CONFIG;
