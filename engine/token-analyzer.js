export class TokenAnalyzer {
  analyze(token) {
    const warnings = [];

    if (!token || typeof token !== "object") {
      throw new Error("Invalid token data.");
    }

    const {
      liquidityUSD,
      volume24hUSD,
      marketCapUSD,
      holderCount,
      top10HolderPercent,
      developerHoldingPercent,
      liquidityLocked
    } = token;

    const required = [
      liquidityUSD,
      volume24hUSD,
      marketCapUSD,
      holderCount,
      top10HolderPercent,
      developerHoldingPercent
    ];

    if (!required.every(Number.isFinite)) {
      return {
        status: "UNVERIFIED",
        riskScore: null,
        warnings: ["Missing or invalid token data."]
      };
    }

    if (liquidityUSD < 10000)
      warnings.push("Low liquidity.");

    if (top10HolderPercent > 50)
      warnings.push("High concentration among top 10 holders.");

    if (developerHoldingPercent > 10)
      warnings.push("High developer wallet concentration.");

    if (liquidityLocked !== true)
      warnings.push("Liquidity lock not verified.");

    if (volume24hUSD > marketCapUSD * 5)
      warnings.push("Unusually high trading volume.");

    if (holderCount < 20)
      warnings.push("Very small holder base.");

    const riskScore = Math.min(
      100,
      warnings.length * 20
    );

    return {
      status: warnings.length ? "REVIEW" : "INITIAL_PASS",
      riskScore,
      warnings
    };
  }
      }
