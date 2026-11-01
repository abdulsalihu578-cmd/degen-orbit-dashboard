import CONFIG from "./config.js";

export class PortfolioManager {
  constructor(startingCapital) {
    if (!Number.isFinite(startingCapital) || startingCapital <= 0) {
      throw new Error("Starting capital must be greater than zero.");
    }

    this.startingCapital = startingCapital;
    this.cash = startingCapital;
    this.positions = new Map();
    this.nextId = 1;
    this.dailyLoss = 0;
    this.paused = false;
  }

  openPosition(token, amountUSD, entryPrice) {
    if (this.paused) throw new Error("Trading is paused.");
    if (!token || !Number.isFinite(entryPrice) || entryPrice <= 0) {
      throw new Error("Invalid token or entry price.");
    }
    if (!Number.isFinite(amountUSD) || amountUSD <= 0) {
      throw new Error("Invalid trade amount.");
    }
    if (this.positions.size >= CONFIG.risk.maxOpenPositions) {
      throw new Error("Maximum open positions reached.");
    }
    if (this.positions.has(token)) {
      throw new Error("Position already exists for this token.");
    }
    if (amountUSD > this.cash) {
      throw new Error("Insufficient paper-trading cash.");
    }

    const exposure = [...this.positions.values()]
      .reduce((total, position) => total + position.amountUSD, 0);

    const maxExposure =
      this.startingCapital *
      CONFIG.risk.maxPortfolioExposurePercent / 100;

    if (exposure + amountUSD > maxExposure) {
      throw new Error("Portfolio exposure limit exceeded.");
    }

    const position = {
      id: this.nextId++,
      token,
      amountUSD,
      entryPrice,
      quantity: amountUSD / entryPrice,
      currentPrice: entryPrice,
      status: "OPEN"
    };

    this.cash -= amountUSD;
    this.positions.set(token, position);

    return position;
  }

  updatePrice(token, currentPrice) {
    const position = this.positions.get(token);

    if (!position || !Number.isFinite(currentPrice) || currentPrice <= 0) {
      throw new Error("Invalid position or price.");
    }

    position.currentPrice = currentPrice;

    return {
      token,
      profitLoss:
        position.quantity * currentPrice - position.amountUSD
    };
  }

  closePosition(token) {
    const position = this.positions.get(token);

    if (!position) throw new Error("Position not found.");

    const proceeds = position.quantity * position.currentPrice;
    const profitLoss = proceeds - position.amountUSD;

    this.cash += proceeds;
    this.positions.delete(token);

    return { token, proceeds, profitLoss };
  }

  getSummary() {
    const openValue = [...this.positions.values()]
      .reduce((total, p) => total + p.quantity * p.currentPrice, 0);

    return {
      cash: this.cash,
      openPositions: this.positions.size,
      openValue,
      totalEquity: this.cash + openValue
    };
  }

  emergencyStop() {
    this.paused = true;
  }
  }
