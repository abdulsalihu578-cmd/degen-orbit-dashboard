export class LiquidityMonitor {
  analyze(data) {
    if (!data || typeof data !== "object") {
      return {
        status: "UNVERIFIED",
        warnings: ["Liquidity data unavailable."]
      };
    }

    const {
      currentLiquidityUSD,
      previousLiquidityUSD,
      estimatedSellImpactPercent
    } = data;

    if (
      !Number.isFinite(currentLiquidityUSD) ||
      !Number.isFinite(previousLiquidityUSD) ||
      !Number.isFinite(estimatedSellImpactPercent) ||
      currentLiquidityUSD < 0 ||
      previousLiquidityUSD < 0 ||
      estimatedSellImpactPercent < 0
    ) {
      return {
        status: "UNVERIFIED",
        warnings: ["Invalid liquidity readings."]
      };
    }

    const warnings = [];

    if (currentLiquidityUSD < 10000) {
      warnings.push("Liquidity is below the minimum threshold.");
    }

    if (
      previousLiquidityUSD > 0 &&
      currentLiquidityUSD < previousLiquidityUSD * 0.8
    ) {
      warnings.push("Liquidity has fallen by more than 20%.");
    }

    if (estimatedSellImpactPercent > 5) {
      warnings.push("Estimated selling price impact is high.");
    }

    return {
      status: warnings.length ? "HIGH_ATTENTION" : "INITIAL_PASS",
      currentLiquidityUSD,
      estimatedSellImpactPercent,
      warnings
    };
  }
}
