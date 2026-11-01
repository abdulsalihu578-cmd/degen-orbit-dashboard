export class ExitEngine {
  evaluate(position, market) {
    if (!position || !market) {
      return {
        action: "HOLD",
        reason: "Position or market data missing."
      };
    }

    const {
      entryPrice,
      currentPrice,
      stopLossPercent = 10,
      takeProfitPercent = 20
    } = position;

    const {
      liquidityChange5m,
      sellabilityVerified
    } = market;

    if (
      !Number.isFinite(entryPrice) ||
      entryPrice <= 0 ||
      !Number.isFinite(currentPrice) ||
      currentPrice <= 0 ||
      !Number.isFinite(liquidityChange5m)
    ) {
      return {
        action: "HOLD",
        reason: "Invalid or incomplete data."
      };
    }

    const changePercent =
      ((currentPrice - entryPrice) / entryPrice) * 100;

    if (sellabilityVerified !== true) {
      return {
        action: "BLOCKED",
        reason: "Sellability is not verified."
      };
    }

    if (liquidityChange5m <= -15) {
      return {
        action: "SELL_REVIEW",
        reason: "Rapid liquidity decline."
      };
    }

    if (changePercent <= -stopLossPercent) {
      return {
        action: "SELL_SIGNAL",
        reason: "Stop-loss threshold reached."
      };
    }

    if (changePercent >= takeProfitPercent) {
      return {
        action: "SELL_SIGNAL",
        reason: "Take-profit threshold reached."
      };
    }

    return {
      action: "HOLD",
      reason: "Exit thresholds not reached.",
      profitPercent: Number(changePercent.toFixed(2))
    };
  }
}
