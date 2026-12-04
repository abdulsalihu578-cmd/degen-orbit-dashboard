import type { WalletScore } from "./wallet-scorer.js";
import type { WashResult } from "./wash-trading.js";
import type { TokenSafety } from "./token-safety.js";

export type DecisionGate = { code: string; passed: boolean; detail: string | null };

export type BuyDecision = {
  action: "BUY" | "SKIP";
  reasons: string[];
  gates: DecisionGate[];
};

export type SellDecision = {
  action: "CLOSE" | "EMERGENCY_CLOSE" | "HOLD" | "NONE";
  reason: string;
  reasons: string[];
};

export type CopyInvestigation = {
  mint: string;
  symbol: string | null;
  fresh: boolean;
  freshReason: string | null;
  ageMs: number | null;
  safety: TokenSafety;
  entry: {
    lagSeconds: number | null;
    driftPercent: number | null;
    slippageEstimatePercent: number | null;
    roundTripCostPercent: number | null;
    traderPriceSolPerToken: number | null;
  };
  tick: {
    tokenAddress: string;
    symbol: string | null;
    priceUSD: number;
    liquidityUSD: number;
    volume24hUSD: number;
    marketCapUSD: number;
    priceChange5m: number | null;
    priceChange1h: number | null;
  };
};

export function evaluateBuy(
  input?: {
    trader?: WalletScore | null;
    wash?: WashResult | null;
    investigation?: CopyInvestigation | null;
    signal?: { signal: string; reason: string } | null;
    risk?: { approved: boolean; reasons: string[] } | null;
    position?: { hasOpen: boolean; cooldownActive: boolean } | null;
  },
  limits?: {
    minTraderScore?: number;
    minTraderConfidence?: number;
    maxEntryLagSeconds?: number;
    maxEntryDriftPercent?: number;
    maxEstimatedRoundTripCostPercent?: number;
  },
): BuyDecision;

export function evaluateSell(input?: {
  position?: {
    token?: string;
    entryPrice?: number;
    currentPrice?: number;
    profitPercent?: number | null;
  } | null;
  exit?: { action: string; reason?: string } | null;
  traderExit?: {
    seen?: boolean;
    fullExit?: boolean;
    liquidityDropPercent?: number | null;
  } | null;
}): SellDecision;
