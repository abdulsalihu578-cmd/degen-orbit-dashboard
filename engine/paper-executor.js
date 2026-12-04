export class PaperExecutor {
  constructor(portfolio) {
    if (!portfolio) {
      throw new Error("Portfolio manager is required.");
    }

    this.portfolio = portfolio;
  }

  // `meta` is optional Phase 3 copy context (source wallet, trader entry, lag).
  buy(token, amountUSD, price, meta = null) {
    return this.portfolio.openPosition(token, amountUSD, price, meta);
  }

  sell(token) {
    return this.portfolio.closePosition(token);
  }

  getOpenPositions() {
    return [...this.portfolio.positions.values()];
  }
}
