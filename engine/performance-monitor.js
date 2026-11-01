export class PerformanceMonitor {
  constructor() {
    this.closedTrades = [];
  }

  recordTrade(trade) {
    if (
      !trade ||
      typeof trade.token !== "string" ||
      !Number.isFinite(trade.entryPrice) ||
      !Number.isFinite(trade.exitPrice) ||
      !Number.isFinite(trade.amountUSD) ||
      trade.entryPrice <= 0 ||
      trade.exitPrice <= 0 ||
      trade.amountUSD <= 0
    ) {
      throw new Error("Invalid trade record.");
    }

    const profitLoss =
      (trade.exitPrice - trade.entryPrice) /
      trade.entryPrice * trade.amountUSD;

    const result = {
      token: trade.token,
      amountUSD: trade.amountUSD,
      profitLoss,
      returnPercent: (profitLoss / trade.amountUSD) * 100,
      closedAt: new Date().toISOString()
    };

    this.closedTrades.push(result);
    return result;
  }

  getSummary() {
    const wins = this.closedTrades.filter(t => t.profitLoss > 0).length;
    const losses = this.closedTrades.filter(t => t.profitLoss < 0).length;
    const totalProfitLoss = this.closedTrades.reduce(
      (sum, trade) => sum + trade.profitLoss,
      0
    );

    return {
      totalTrades: this.closedTrades.length,
      wins,
      losses,
      winRate: this.closedTrades.length
        ? (wins / this.closedTrades.length) * 100
        : 0,
      totalProfitLoss
    };
  }
}
