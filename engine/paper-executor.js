export class PaperExecutor {
  constructor(portfolio) {
    if (!portfolio) {
      throw new Error("Portfolio manager is required.");
    }

    this.portfolio = portfolio;
  }

  buy(token, amountUSD, price) {
    return this.portfolio.openPosition(token, amountUSD, price);
  }

  sell(token) {
    return this.portfolio.closePosition(token);
  }

  getOpenPositions() {
    return [...this.portfolio.positions.values()];
  }
}
