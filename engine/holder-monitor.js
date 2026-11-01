export class HolderMonitor {
  analyze(data) {
    if (!data || typeof data !== "object") {
      return {
        status: "UNVERIFIED",
        warnings: ["Holder data unavailable."]
      };
    }

    const { holderCount, top10HolderPercent, largestHolderPercent } = data;

    if (
      !Number.isInteger(holderCount) ||
      holderCount < 0 ||
      !Number.isFinite(top10HolderPercent) ||
      !Number.isFinite(largestHolderPercent) ||
      top10HolderPercent < 0 ||
      top10HolderPercent > 100 ||
      largestHolderPercent < 0 ||
      largestHolderPercent > 100
    ) {
      return {
        status: "UNVERIFIED",
        warnings: ["Invalid or incomplete holder data."]
      };
    }

    const warnings = [];

    if (holderCount < 20) {
      warnings.push("Token has fewer than 20 holders.");
    }

    if (top10HolderPercent > 50) {
      warnings.push("Top 10 holders control more than 50% of supply.");
    }

    if (largestHolderPercent > 20) {
      warnings.push("One holder controls more than 20% of supply.");
    }

    return {
      status: warnings.length ? "HIGH_ATTENTION" : "INITIAL_PASS",
      holderCount,
      top10HolderPercent,
      largestHolderPercent,
      warnings
    };
  }
}
