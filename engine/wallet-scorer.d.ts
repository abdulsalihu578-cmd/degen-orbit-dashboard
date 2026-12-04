export type ClosedTrade = {
  mint: string;
  pnlSol: number;
  returnPercent: number;
  closedAt: number;
  holdMs?: number | null;
};

export type WalletScore = {
  address: string | null;
  status: "EVALUATED" | "INSUFFICIENT_DATA";
  score: number | null;
  grade: "A" | "B" | "C" | "D" | "F" | null;
  confidence: number;
  metrics: {
    trades: number;
    distinctMints: number;
    historyDays: number;
    winRate: number | null;
    medianReturnPercent: number | null;
    averageReturnPercent?: number | null;
    profitFactor: number | null;
    maxDrawdownPercent: number | null;
    bestTradeShare: number | null;
    pnlExBestSol?: number | null;
    consistencyPercent?: number | null;
  };
  exclusions: string[];
};

export class WalletScorer {
  constructor(options?: { minTrades?: number; minDistinctMints?: number; minHistoryDays?: number });
  score(profile: {
    address: string;
    label?: string | null;
    closedTrades: ClosedTrade[];
  }): WalletScore;
}
