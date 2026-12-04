export type LedgerRecord = {
  tokenAddress: string;
  symbol: string | null;
  sourceWallet: string | null;
  amountUsd: number;
  entryPriceUsd: number;
  exitPriceUsd: number;
  pnlUsd: number;
  returnPercent: number | null;
  entryDelayMs: number | null;
  entryDriftPercent: number | null;
  slippagePercent: number | null;
  feesUsd: number | null;
  holdMs: number | null;
  exitReason: string | null;
  traderReturnPercent: number | null;
  closedAt: number;
};

export type LedgerSummary = {
  trades: number;
  wins: number;
  losses: number;
  winRate: number | null;
  netPnlUsd: number | null;
  grossWinUsd: number | null;
  grossLossUsd: number | null;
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
};

export class PaperLedger {
  constructor(startingCapital?: number);
  records: LedgerRecord[];
  record(trade: {
    tokenAddress: string;
    symbol?: string | null;
    sourceWallet?: string | null;
    amountUsd: number;
    entryPriceUsd: number;
    exitPriceUsd: number;
    pnlUsd: number;
    entryDelayMs?: number | null;
    entryDriftPercent?: number | null;
    slippagePercent?: number | null;
    feesUsd?: number | null;
    holdMs?: number | null;
    exitReason?: string | null;
    traderReturnPercent?: number | null;
    closedAt?: number;
  }): LedgerRecord;
  summary(): LedgerSummary;
  byTrader(): {
    address: string;
    trades: number;
    netPnlUsd: number | null;
    averageReturnPercent: number | null;
    winRate: number | null;
  }[];
}
