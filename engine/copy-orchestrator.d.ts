import type { ClosedTrade, WalletScore } from "./wallet-scorer.js";
import type { WashResult } from "./wash-trading.js";
import type { LedgerSummary } from "./paper-ledger.js";
import type { CopyInvestigation } from "./copy-decision.js";

export type CopyEvent = {
  wallet: string;
  mint: string;
  symbol?: string | null;
  side: "BUY" | "SELL";
  signature: string;
  blockTime: number;
  tokenAmount: number;
  solAmount: number;
  priceSolPerToken: number;
  fullExit?: boolean;
};

export type CopyMarket = {
  priceUSD: number;
  liquidityUSD: number;
  liquidityChange5m: number | null;
  // Only true when on-chain safety checks verified the token can be sold.
  sellabilityVerified?: boolean;
};

export type CopyDecisionRecord = {
  wallet: string | null;
  mint: string | null;
  symbol: string | null;
  side: string | null;
  signature: string | null;
  blockTime: number | null;
  action: "BUY" | "SKIP" | "CLOSE" | "EMERGENCY_CLOSE" | "HOLD" | "IGNORE";
  opened?: boolean;
  closed?: boolean;
  reasons: string[];
  gates?: { code: string; passed: boolean; detail: string | null }[];
  amountUSD?: number;
  signal?: string | null;
  riskScore?: number | null;
  safetyBlockers?: string[];
  unverified?: string[];
  entry?: CopyInvestigation["entry"];
  traderScore?: number | null;
  traderGrade?: string | null;
  profitPercent?: number | null;
  exitReason?: string | null;
  profitLossUSD?: number | null;
  exitPriceUSD?: number | null;
  tokenAddress?: string | null;
  ledgerRecord?: unknown;
  detail?: string;
};

export type CopyPortfolioSummary = {
  cash: number;
  openPositions: number;
  openValue: number;
  investedValue: number;
  unrealizedPnL: number;
  realizedPnL: number;
  feesPaidUSD: number;
  totalEquity: number;
  positions: {
    id: number;
    token: string;
    amountUSD: number;
    entryPrice: number;
    currentPrice: number;
    openedAt: number | null;
    meta: Record<string, unknown> | null;
  }[];
};

export type CopyCycleResult = {
  mode: "PAPER_TRADING";
  liveTrading: false;
  traders: (WalletScore & { label: string | null })[];
  decisions: CopyDecisionRecord[];
  opened: number;
  closed: number;
  autoClosed: CopyDecisionRecord[];
  portfolio: CopyPortfolioSummary;
  ledger: LedgerSummary;
  byTrader: {
    address: string;
    trades: number;
    netPnlUsd: number | null;
    averageReturnPercent: number | null;
    winRate: number | null;
  }[];
};

export type CopyPortfolio = {
  positions: Map<
    string,
    {
      id: number;
      token: string;
      amountUSD: number;
      entryPrice: number;
      currentPrice: number;
      openedAt?: number | null;
      meta: Record<string, unknown> | null;
    }
  >;
  getSummary(): CopyPortfolioSummary;
  openPosition(
    token: string,
    amountUSD: number,
    entryPrice: number,
    meta?: Record<string, unknown> | null,
  ): unknown;
  updatePrice(token: string, price: number): unknown;
  closePosition(token: string): unknown;
};

export class CopyTradingOrchestrator {
  constructor(options?: {
    startingCapital?: number;
    ledger?: unknown;
    limits?: Record<string, number>;
  });
  portfolio: CopyPortfolio;
  assertPaperOnly(): void;
  sizePosition(): { amountUSD: number; allocationPercent: number };
  runCycle(input?: {
    now?: number;
    traders?: { address: string; label?: string | null; closedTrades: ClosedTrade[] }[];
    events?: CopyEvent[];
    investigations?: Record<string, CopyInvestigation>;
    markets?: Record<string, CopyMarket>;
    washByWallet?: Record<string, WashResult>;
  }): CopyCycleResult;
}
