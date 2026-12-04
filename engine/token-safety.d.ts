export type SafetyBlocker = { code: string; detail: string };

export type TokenSafety = {
  ok: boolean;
  riskScore: number;
  blockers: SafetyBlocker[];
  warnings: string[];
  unverified: string[];
  verified: {
    mintAuthorityRevoked: boolean;
    freezeAuthorityAbsent: boolean;
    top10HolderPercent: number | null;
    holderCount: number | null;
    developerHoldingPercent: number | null;
    liquidityLocked: boolean | null;
  };
  observations: {
    liquidityUSD: number | null;
    volume24hUSD: number | null;
    marketCapUSD: number | null;
  };
};

export function assessTokenSafety(
  observations?: {
    liquidityUSD?: number | null;
    volume24hUSD?: number | null;
    marketCapUSD?: number | null;
    holderCount?: number | null;
    top10HolderPercent?: number | null;
    developerHoldingPercent?: number | null;
    liquidityLocked?: boolean | null;
    mintAuthorityRevoked?: boolean | null;
    freezeAuthorityAbsent?: boolean | null;
  },
  limits?: {
    minimumLiquidityUSD?: number;
    maxTop10HolderPercent?: number;
    minHolderCount?: number;
  },
): TokenSafety;
