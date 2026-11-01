export class MarketMonitor {
  analyzeMarket(data) {
    const warnings = [];

    if (!data || typeof data !== "object") {
      return {
        status: "UNVERIFIED",
        warnings: ["Market data unavailable."]
      };
    }

    const {
      priceChange5m,
      priceChange1h,
      liquidityChange5m,
      volumeChange5m
    } = data;

    const values = [
      priceChange5m,
      priceChange1h,
      liquidityChange5m,
      volumeChange5m
    ];

    if (!values.every(Number.isFinite)) {
      return {
        status: "UNVERIFIED",
        warnings: ["Incomplete or invalid market data."]
      };
    }

    if (priceChange5m <= -10) {
      warnings.push("Sharp price decline detected.");
    }

    if (priceChange1h <= -20) {
      warnings.push("Major hourly price decline.");
    }

    if (liquidityChange5m <= -15) {
      warnings.push("Rapid liquidity reduction detected.");
    }

    if (volumeChange5m < -70) {
      warnings.push("Trading volume has dropped sharply.");
    }

    return {
      status: warnings.length ? "DANGER" : "NO_ALERT",
      warnings,
      recommendation: warnings.length
        ? "Block new paper entries and review open positions."
        : "Continue monitoring."
    };
  }
}
