export class MarketDataNormalizer {
  normalize(data) {
    if (!data || typeof data !== "object") {
      throw new Error("Market data is missing.");
    }

    const normalized = {
      tokenAddress: data.tokenAddress,
      priceUSD: Number(data.priceUSD),
      liquidityUSD: Number(data.liquidityUSD),
      volume24hUSD: Number(data.volume24hUSD),
      marketCapUSD: Number(data.marketCapUSD),
      timestamp: data.timestamp
    };

    if (
      typeof normalized.tokenAddress !== "string" ||
      !normalized.tokenAddress.trim() ||
      !Number.isFinite(normalized.priceUSD) ||
      normalized.priceUSD <= 0 ||
      !Number.isFinite(normalized.liquidityUSD) ||
      normalized.liquidityUSD < 0 ||
      !Number.isFinite(normalized.volume24hUSD) ||
      normalized.volume24hUSD < 0 ||
      !Number.isFinite(normalized.marketCapUSD) ||
      normalized.marketCapUSD < 0
    ) {
      throw new Error("Invalid market data.");
    }

    return normalized;
  }
}
