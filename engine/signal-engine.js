export class SignalEngine {
  evaluate(data) {
    const required = [
      data?.priceChange5m,
      data?.priceChange1h,
      data?.volume24hUSD,
      data?.liquidityUSD,
      data?.riskScore
    ];

    if (!required.every(Number.isFinite)) {
      return {
        signal: "WAIT",
        reason: "Missing or invalid market data."
      };
    }

    if (
      data.liquidityUSD < 10000 ||
      data.riskScore > 50 ||
      data.riskScore < 0
    ) {
      return {
        signal: "BLOCK",
        reason: "Liquidity or token risk is unacceptable."
      };
    }

    if (
      data.priceChange5m > 0 &&
      data.priceChange1h > 0 &&
      data.volume24hUSD > 0
    ) {
      return {
        signal: "PAPER_BUY_CANDIDATE",
        reason: "Initial entry conditions satisfied."
      };
    }

    return {
      signal: "WAIT",
      reason: "Entry conditions not satisfied."
    };
  }
}
