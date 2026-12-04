// Server-only trade investigation. Assembles one CopyInvestigation from
// observations only: the live market snapshot, on-chain safety, the tracked
// trader's own execution, and our estimated execution cost.

import CONFIG from "../../../engine/config.js";
import { assessTokenSafety } from "../../../engine/token-safety.js";
import type { CopyInvestigation } from "../../../engine/copy-decision.js";
import type { Token } from "@/lib/mock-data";
import { assessFreshness } from "../market-data/freshness";
import type { CreditMeter } from "./credits";
import { fetchOnChainSafety, type OnChainSafety } from "./providers/token-safety";
import type { TraderTrade } from "./types";

const PAPER_FEE_PERCENT = CONFIG.fees.paperTradingFeePercent;

export type InvestigateInput = {
  trade: TraderTrade;
  token: Token;
  dataAsOf: string | null;
  now: number;
  solPriceUsd: number | null;
  amountUSD: number;
  meter?: CreditMeter;
  safetyLoader?: (mint: string, meter?: CreditMeter) => Promise<OnChainSafety>;
};

// Rough constant-product price impact against one side of the pool. Labelled an
// estimate everywhere it is shown; never used as a fact.
export function estimateSlippagePercent(amountUSD: number, liquidityUSD: number): number | null {
  if (!Number.isFinite(amountUSD) || amountUSD <= 0) return null;
  if (!Number.isFinite(liquidityUSD) || liquidityUSD <= 0) return null;
  return Math.min(100, (amountUSD / (liquidityUSD / 2)) * 100);
}

export async function investigateToken(input: InvestigateInput): Promise<CopyInvestigation> {
  const { trade, token, dataAsOf, now, solPriceUsd, amountUSD } = input;
  const safetyLoader = input.safetyLoader ?? fetchOnChainSafety;
  const onChain = await safetyLoader(trade.mint, input.meter);

  const freshness = assessFreshness(dataAsOf, now);

  const safety = assessTokenSafety(
    {
      liquidityUSD: token.liquidity,
      volume24hUSD: token.volume24h,
      marketCapUSD: token.mcap,
      holderCount: onChain.holderCount,
      top10HolderPercent: onChain.top10HolderPercent,
      // Developer identity and LP lock are not resolvable from plain RPC.
      developerHoldingPercent: null,
      liquidityLocked: null,
      mintAuthorityRevoked: onChain.mintAuthorityRevoked,
      freezeAuthorityAbsent: onChain.freezeAuthorityAbsent,
    },
    {
      minimumLiquidityUSD: CONFIG.safety.minimumLiquidityUSD,
      maxTop10HolderPercent: CONFIG.smartMoney.minTop10HolderPercent,
      minHolderCount: CONFIG.smartMoney.minHolderCount,
    },
  );

  const lagSeconds = Math.max(0, now / 1000 - trade.blockTime);

  // Entry drift is measured in SOL per token, so it needs no USD feed.
  const currentSolPerToken =
    Number.isFinite(solPriceUsd) && (solPriceUsd as number) > 0
      ? token.price / (solPriceUsd as number)
      : null;
  const driftPercent =
    currentSolPerToken !== null && trade.priceSolPerToken > 0
      ? ((currentSolPerToken - trade.priceSolPerToken) / trade.priceSolPerToken) * 100
      : null;

  const slippage = estimateSlippagePercent(amountUSD, token.liquidity);
  const roundTripCostPercent = slippage === null ? null : PAPER_FEE_PERCENT * 2 + slippage * 2;

  return {
    mint: trade.mint,
    symbol: token.symbol ?? null,
    fresh: freshness.fresh,
    freshReason: freshness.reason,
    ageMs: freshness.ageMs,
    safety,
    entry: {
      lagSeconds,
      driftPercent: driftPercent === null ? null : Number(driftPercent.toFixed(2)),
      slippageEstimatePercent: slippage === null ? null : Number(slippage.toFixed(3)),
      roundTripCostPercent:
        roundTripCostPercent === null ? null : Number(roundTripCostPercent.toFixed(3)),
      traderPriceSolPerToken: trade.priceSolPerToken,
    },
    tick: {
      tokenAddress: trade.mint,
      symbol: token.symbol ?? null,
      priceUSD: token.price,
      liquidityUSD: token.liquidity,
      volume24hUSD: token.volume24h,
      marketCapUSD: token.mcap,
      priceChange5m: typeof token.change5m === "number" ? token.change5m : null,
      priceChange1h: typeof token.change1h === "number" ? token.change1h : null,
    },
  };
}
