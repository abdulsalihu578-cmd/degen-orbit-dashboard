// Phase 3 token safety from verified observations only. Pure: every input is
// something a caller actually observed. A missing observation is never treated
// as safe — mint and freeze authority fail closed because they are always
// verifiable on-chain.

const finite = (value) => typeof value === "number" && Number.isFinite(value);

export const DEFAULT_SAFETY_LIMITS = {
  minimumLiquidityUSD: 10000,
  maxTop10HolderPercent: 55,
  minHolderCount: 20,
};

export function assessTokenSafety(observations = {}, limits = {}) {
  const options = { ...DEFAULT_SAFETY_LIMITS, ...limits };
  const {
    liquidityUSD = null,
    volume24hUSD = null,
    marketCapUSD = null,
    holderCount = null,
    top10HolderPercent = null,
    developerHoldingPercent = null,
    liquidityLocked = null,
    mintAuthorityRevoked = null,
    freezeAuthorityAbsent = null,
  } = observations ?? {};

  const blockers = [];
  const warnings = [];
  const unverified = [];

  if (!finite(liquidityUSD) || liquidityUSD < options.minimumLiquidityUSD) {
    blockers.push({
      code: "INSUFFICIENT_LIQUIDITY",
      detail: finite(liquidityUSD)
        ? `Liquidity $${Math.round(liquidityUSD)} is below the $${options.minimumLiquidityUSD} floor.`
        : "Liquidity is unknown.",
    });
  }

  if (mintAuthorityRevoked !== true) {
    blockers.push({
      code: "MINT_AUTHORITY_UNVERIFIED",
      detail:
        mintAuthorityRevoked === false
          ? "Mint authority is still active."
          : "Mint authority could not be verified.",
    });
  }

  if (freezeAuthorityAbsent !== true) {
    blockers.push({
      code: "FREEZE_AUTHORITY_UNVERIFIED",
      detail:
        freezeAuthorityAbsent === false
          ? "Freeze authority is still active."
          : "Freeze authority could not be verified.",
    });
  }

  if (finite(top10HolderPercent)) {
    if (top10HolderPercent > options.maxTop10HolderPercent) {
      blockers.push({
        code: "HOLDER_CONCENTRATION",
        detail: `Top 10 holders control ${top10HolderPercent.toFixed(1)}% of supply.`,
      });
    }
  } else {
    unverified.push("top10HolderPercent");
  }

  if (finite(holderCount)) {
    if (holderCount < options.minHolderCount) {
      warnings.push(`Only ${holderCount} holders observed.`);
    }
  } else {
    unverified.push("holderCount");
  }

  if (finite(developerHoldingPercent)) {
    if (developerHoldingPercent > 10) {
      warnings.push(`Developer holds ${developerHoldingPercent.toFixed(1)}% of supply.`);
    }
  } else {
    unverified.push("developerHoldingPercent");
  }

  if (liquidityLocked === false) {
    warnings.push("Liquidity lock reported as not locked.");
  } else if (liquidityLocked !== true) {
    unverified.push("liquidityLocked");
  }

  if (finite(volume24hUSD) && finite(marketCapUSD) && marketCapUSD > 0) {
    if (volume24hUSD > marketCapUSD * 5) {
      warnings.push("Unusually high 24h volume against market cap.");
    }
  }

  const riskScore = Math.min(
    100,
    blockers.length * 40 + warnings.length * 15 + unverified.length * 5,
  );

  return {
    ok: blockers.length === 0,
    riskScore,
    blockers,
    warnings,
    unverified,
    verified: {
      mintAuthorityRevoked: mintAuthorityRevoked === true,
      freezeAuthorityAbsent: freezeAuthorityAbsent === true,
      top10HolderPercent: finite(top10HolderPercent) ? top10HolderPercent : null,
      holderCount: finite(holderCount) ? holderCount : null,
      developerHoldingPercent: finite(developerHoldingPercent) ? developerHoldingPercent : null,
      liquidityLocked: liquidityLocked === true ? true : liquidityLocked === false ? false : null,
    },
    observations: {
      liquidityUSD: finite(liquidityUSD) ? liquidityUSD : null,
      volume24hUSD: finite(volume24hUSD) ? volume24hUSD : null,
      marketCapUSD: finite(marketCapUSD) ? marketCapUSD : null,
    },
  };
}
