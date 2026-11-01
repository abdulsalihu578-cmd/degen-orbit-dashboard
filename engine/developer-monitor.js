export class DeveloperMonitor {
  analyze(activity) {
    if (!activity || typeof activity !== "object") {
      return {
        status: "UNVERIFIED",
        warnings: ["Developer activity unavailable."]
      };
    }

    const {
      developerWallet,
      recentSellPercent,
      liquidityRemovedUSD,
      ownershipChanged,
      suspiciousTransfers
    } = activity;

    const values = [
      recentSellPercent,
      liquidityRemovedUSD,
      suspiciousTransfers
    ];

    if (
      typeof developerWallet !== "string" ||
      !values.every(Number.isFinite) ||
      typeof ownershipChanged !== "boolean"
    ) {
      return {
        status: "UNVERIFIED",
        warnings: ["Incomplete developer activity data."]
      };
    }

    const warnings = [];

    if (recentSellPercent >= 20) {
      warnings.push("Developer has sold a significant token amount.");
    }

    if (liquidityRemovedUSD > 0) {
      warnings.push("Developer-associated liquidity removal detected.");
    }

    if (ownershipChanged) {
      warnings.push("Token ownership changed.");
    }

    if (suspiciousTransfers > 0) {
      warnings.push("Suspicious developer transfers detected.");
    }

    return {
      developerWallet,
      status: warnings.length ? "HIGH_ATTENTION" : "NO_ALERT",
      warnings
    };
  }
}
