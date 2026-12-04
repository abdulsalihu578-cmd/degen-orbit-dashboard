import CONFIG from "./config.js";

const feePercent = () => CONFIG.fees.paperTradingFeePercent;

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
    this.realizedPnL = 0;
    this.feesPaidUSD = 0;
    this.paused = false;
  }

  openPosition(token, amountUSD, entryPrice, meta = null) {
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

    const entryFeeUSD = amountUSD * feePercent() / 100;

    if (amountUSD + entryFeeUSD > this.cash) {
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
      entryFeeUSD,
      status: "OPEN",
      openedAt: Date.now(),
      // Phase 3 copy metadata (source wallet, trader entry, lag). Null for the
      // Phase 2 market-driven entries, which pass no metadata.
      meta: meta && typeof meta === "object" ? meta : null
    };

    this.cash -= amountUSD + entryFeeUSD;
    this.feesPaidUSD += entryFeeUSD;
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
      profitLoss: this.unrealizedFor(position)
    };
  }

  // Unrealised P&L is net of the exit fee the position would pay if closed now.
  unrealizedFor(position) {
    const grossValue = position.quantity * position.currentPrice;
    const exitFeeUSD = grossValue * feePercent() / 100;
    return grossValue - exitFeeUSD - position.amountUSD - position.entryFeeUSD;
  }

  closePosition(token) {
    const position = this.positions.get(token);

    if (!position) throw new Error("Position not found.");

    const grossProceeds = position.quantity * position.currentPrice;
    const exitFeeUSD = grossProceeds * feePercent() / 100;
    const proceeds = grossProceeds - exitFeeUSD;
    const profitLoss =
      proceeds - position.amountUSD - position.entryFeeUSD;

    this.cash += proceeds;
    this.feesPaidUSD += exitFeeUSD;
    this.realizedPnL += profitLoss;
    this.positions.delete(token);

    return {
      token,
      proceeds,
      feesUSD: position.entryFeeUSD + exitFeeUSD,
      profitLoss,
      // Phase 3: callers need the entry side to record a ledger row.
      amountUSD: position.amountUSD,
      entryPrice: position.entryPrice,
      exitPrice: position.currentPrice,
      meta: position.meta ?? null,
      openedAt: position.openedAt ?? null
    };
  }

  getSummary() {
    const positions = [...this.positions.values()];
    const openValue = positions.reduce(
      (total, p) => total + p.quantity * p.currentPrice, 0
    );
    const investedValue = positions.reduce(
      (total, p) => total + p.amountUSD + p.entryFeeUSD, 0
    );
    const unrealizedPnL = positions.reduce(
      (total, p) => total + this.unrealizedFor(p), 0
    );

    return {
      cash: this.cash,
      openPositions: positions.length,
      openValue,
      investedValue,
      unrealizedPnL,
      realizedPnL: this.realizedPnL,
      feesPaidUSD: this.feesPaidUSD,
      totalEquity: this.cash + investedValue + unrealizedPnL,
      positions: positions.map((position) => ({
        id: position.id,
        token: position.token,
        amountUSD: position.amountUSD,
        entryPrice: position.entryPrice,
        currentPrice: position.currentPrice,
        openedAt: position.openedAt ?? null,
        meta: position.meta ?? null
      }))
    };
  }

  emergencyStop() {
    this.paused = true;
  }
}
