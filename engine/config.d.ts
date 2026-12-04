declare const CONFIG: {
  name: string;
  network: string;
  mode: string;
  liveTrading: boolean;
  risk: {
    maxTradeRiskPercent: number;
    maxDailyLossPercent: number;
    maxOpenPositions: number;
    maxPortfolioExposurePercent: number;
  };
  fees: { paperTradingFeePercent: number };
  marketData: { maxAgeMs: number };
  smartMoney: {
    maxWallets: number;
    pollIntervalMs: number;
    hotPollIntervalMs: number;
    hotWindowMs: number;
    backfillSignatures: number;
    maxEntryLagSeconds: number;
    maxEntryDriftPercent: number;
    maxEstimatedRoundTripCostPercent: number;
    allocationPercent: number;
    tokenCooldownMs: number;
    minTop10HolderPercent: number;
    minHolderCount: number;
    minTraderScore: number;
    minTraderConfidence: number;
    discoveryIntervalMs: number;
    discoverySignatures: number;
    maxCandidatesPerCycle: number;
  };
  credits: { monthlyBudget: number; standardRpcCall: number };
  safety: {
    minimumLiquidityUSD: number;
    blockHighRiskTokens: boolean;
    preventDuplicatePositions: boolean;
    emergencyStop: boolean;
  };
};

export default CONFIG;
