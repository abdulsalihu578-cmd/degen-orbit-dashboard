import CONFIG from "./config.js";

export class RiskEngine {
  constructor(startingCapital) {
    this.startingCapital = startingCapital;
    this.dailyPnL = 0;
    this.emergencyStop = false;
  }

  evaluateTrade({ amountUSD, liquidityUSD, riskScore }) {
    const checks = [];

    if (this.emergencyStop) {
      checks.push("Emergency stop activated.");
    }

    if (!Number.isFinite(amountUSD) || amountUSD <= 0) {
      checks.push("Invalid trade amount.");
    } else if (
      amountUSD > this.startingCapital *
      CONFIG.risk.maxTradeRiskPercent / 100
    ) {
      checks.push("Trade exceeds maximum trade size.");
    }

    if (!Number.isFinite(liquidityUSD) ||
        liquidityUSD < CONFIG.safety.minimumLiquidityUSD) {
      checks.push("Liquidity is insufficient or unverified.");
    }

    if (!Number.isFinite(riskScore) ||
        riskScore < 0 || riskScore > 100) {
      checks.push("Risk score is invalid or unavailable.");
    } else if (riskScore > 70) {
      checks.push("Token risk score is too high.");
    }

    const maxDailyLoss =
      this.startingCapital *
      CONFIG.risk.maxDailyLossPercent / 100;

    if (this.dailyPnL <= -maxDailyLoss) {
      checks.push("Maximum daily loss reached.");
    }

    return {
      approved: checks.length === 0,
      mode: "PAPER_TRADING",
      reasons: checks
    };
  }

  recordRealizedPnL(amount) {
    if (!Number.isFinite(amount)) {
      throw new Error("Invalid P/L amount.");
    }

    this.dailyPnL += amount;
  }

  activateEmergencyStop() {
    this.emergencyStop = true;
  }

  resetEmergencyStop() {
    this.emergencyStop = false;
  }
  }
