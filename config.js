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

  safety: {
    minimumLiquidityUSD: 10000,
    blockHighRiskTokens: true,
    preventDuplicatePositions: true,
    emergencyStop: true
  }
};

export default CONFIG;
