export class DataValidator {
  validateTokenData(data) {
    if (!data || typeof data !== "object") {
      return { valid: false, reason: "Token data is missing." };
    }

    const required = [
      "address",
      "liquidityUSD",
      "volume24hUSD",
      "marketCapUSD"
    ];

    for (const field of required) {
      if (!(field in data)) {
        return { valid: false, reason: `Missing field: ${field}` };
      }
    }

    if (
      typeof data.address !== "string" ||
      !data.address.trim() ||
      !Number.isFinite(data.liquidityUSD) ||
      !Number.isFinite(data.volume24hUSD) ||
      !Number.isFinite(data.marketCapUSD) ||
      data.liquidityUSD < 0 ||
      data.volume24hUSD < 0 ||
      data.marketCapUSD < 0
    ) {
      return { valid: false, reason: "Invalid token data." };
    }

    return {
      valid: true,
      reason: "Basic data checks passed."
    };
  }
      }
