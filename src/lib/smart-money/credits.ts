// Phase 3 credit accounting. Helius Free gives 1,000,000 credits/month, so the
// polling interval is chosen from this arithmetic rather than guessed.

import CONFIG from "../../../engine/config.js";

export const CREDIT_COST = {
  // One standard JSON-RPC call (getSignaturesForAddress, getTransaction, …).
  standardRpcCall: CONFIG.credits.standardRpcCall,
  // One token-safety scan: mint account + largest accounts + batched owners.
  tokenSafetyScan: 3,
  // One discovery scan: signature list + a few parsed transactions.
  discoveryScan: 11,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_DAYS = 30;

export class CreditBudgetError extends Error {
  constructor(budget: number) {
    super(`Monthly credit budget of ${budget} would be exceeded.`);
    this.name = "CreditBudgetError";
  }
}

export class CreditMeter {
  constructor(budget: number = CONFIG.credits.monthlyBudget) {
    this.budget = Number.isFinite(budget) && budget > 0 ? budget : CONFIG.credits.monthlyBudget;
    this.used = 0;
  }

  spend(credits: number) {
    if (!Number.isFinite(credits) || credits < 0) return;
    if (this.used + credits > this.budget) throw new CreditBudgetError(this.budget);
    this.used += credits;
  }

  restore(used: number) {
    if (Number.isFinite(used) && used >= 0) this.used = used;
  }

  snapshot() {
    return {
      used: this.used,
      budget: this.budget,
      remaining: Math.max(0, this.budget - this.used),
    };
  }
}

// Projected monthly spend for the current settings, itemised so the number can
// be checked instead of trusted.
export function estimateMonthlyCredits({
  wallets,
  pollIntervalMs,
  parsesPerWalletPerDay = 10,
  safetyScansPerDay = 20,
  discoveryScansPerDay = 5,
}: {
  wallets: number;
  pollIntervalMs: number;
  parsesPerWalletPerDay?: number;
  safetyScansPerDay?: number;
  discoveryScansPerDay?: number;
}) {
  const pollsPerDay = pollIntervalMs > 0 ? DAY_MS / pollIntervalMs : 0;
  const polling = Math.round(wallets * pollsPerDay * MONTH_DAYS * CREDIT_COST.standardRpcCall);
  const parses = Math.round(
    wallets * parsesPerWalletPerDay * MONTH_DAYS * CREDIT_COST.standardRpcCall,
  );
  const safety = Math.round(safetyScansPerDay * MONTH_DAYS * CREDIT_COST.tokenSafetyScan);
  const discovery = Math.round(discoveryScansPerDay * MONTH_DAYS * CREDIT_COST.discoveryScan);

  return {
    total: polling + parses + safety + discovery,
    breakdown: [
      { label: "Wallet polling", credits: polling },
      { label: "Trade parsing", credits: parses },
      { label: "Token safety scans", credits: safety },
      { label: "Discovery scans", credits: discovery },
    ],
  };
}
