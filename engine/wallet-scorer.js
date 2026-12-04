// Phase 3 trader ranking. Pure: it scores a wallet only from closed trades that
// were actually observed, and refuses to score anything it cannot verify.
//
// Deliberate design: a single lucky trade can never carry a wallet. Profit
// excluding the best trade must still be positive, and a wallet whose profit is
// concentrated in one trade is capped well below the follow threshold.

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const finite = (value) => typeof value === "number" && Number.isFinite(value);
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function mean(values) {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function round(value, places = 2) {
  return finite(value) ? Number(value.toFixed(places)) : null;
}

function gradeFor(score) {
  if (score === null) return null;
  if (score >= 80) return "A";
  if (score >= 65) return "B";
  if (score >= 50) return "C";
  if (score >= 35) return "D";
  return "F";
}

function usableTrades(trades) {
  if (!Array.isArray(trades)) return [];
  return trades.filter(
    (trade) =>
      trade &&
      typeof trade.mint === "string" &&
      finite(trade.pnlSol) &&
      finite(trade.returnPercent) &&
      finite(trade.closedAt),
  );
}

export class WalletScorer {
  constructor(options = {}) {
    this.minTrades = Number.isFinite(options.minTrades) ? options.minTrades : 20;
    this.minDistinctMints = Number.isFinite(options.minDistinctMints)
      ? options.minDistinctMints
      : 3;
    this.minHistoryDays = Number.isFinite(options.minHistoryDays) ? options.minHistoryDays : 14;
  }

  insufficient(address, reason, metrics = {}) {
    return {
      address: address ?? null,
      status: "INSUFFICIENT_DATA",
      score: null,
      grade: null,
      confidence: 0,
      metrics: {
        trades: 0,
        distinctMints: 0,
        historyDays: 0,
        winRate: null,
        medianReturnPercent: null,
        profitFactor: null,
        maxDrawdownPercent: null,
        bestTradeShare: null,
        ...metrics,
      },
      exclusions: [reason],
    };
  }

  score(profile) {
    if (!profile || typeof profile !== "object" || typeof profile.address !== "string") {
      throw new Error("Invalid trader profile.");
    }

    const trades = usableTrades(profile.closedTrades);
    const mints = new Set(trades.map((trade) => trade.mint));
    const ordered = [...trades].sort((a, b) => a.closedAt - b.closedAt);
    const first = ordered[0]?.closedAt ?? null;
    const last = ordered[ordered.length - 1]?.closedAt ?? null;
    const historyDays = first !== null && last !== null ? (last - first) / DAY_MS : 0;

    const baseMetrics = {
      trades: trades.length,
      distinctMints: mints.size,
      historyDays: round(historyDays, 1),
    };

    if (trades.length < this.minTrades) {
      return this.insufficient(
        profile.address,
        `Only ${trades.length} closed trades observed (needs ${this.minTrades}).`,
        baseMetrics,
      );
    }
    if (mints.size < this.minDistinctMints) {
      return this.insufficient(
        profile.address,
        `Trades concentrated in ${mints.size} token(s) (needs ${this.minDistinctMints}).`,
        baseMetrics,
      );
    }
    if (historyDays < this.minHistoryDays) {
      return this.insufficient(
        profile.address,
        `Only ${Math.round(historyDays)} day(s) of history (needs ${this.minHistoryDays}).`,
        baseMetrics,
      );
    }

    const pnls = trades.map((trade) => trade.pnlSol);
    const totalPnl = pnls.reduce((sum, v) => sum + v, 0);
    const bestPnl = Math.max(...pnls);
    const pnlExBest = totalPnl - Math.max(0, bestPnl);
    const bestTradeShare = totalPnl > 0 ? Math.max(0, bestPnl) / totalPnl : null;

    const returns = trades.map((trade) => trade.returnPercent);
    const wins = returns.filter((value) => value > 0);
    const losses = returns.filter((value) => value <= 0);
    const winRate = wins.length / trades.length;
    const grossWinSol = pnls.filter((v) => v > 0).reduce((sum, v) => sum + v, 0);
    const grossLossSol = Math.abs(pnls.filter((v) => v < 0).reduce((sum, v) => sum + v, 0));
    const profitFactor = grossLossSol > 0 ? grossWinSol / grossLossSol : null;

    // Consistency: share of active weeks that closed positive.
    const buckets = new Map();
    for (const trade of ordered) {
      const index = Math.floor((trade.closedAt - first) / WEEK_MS);
      buckets.set(index, (buckets.get(index) ?? 0) + trade.pnlSol);
    }
    const weeks = [...buckets.values()];
    const consistency = weeks.length ? weeks.filter((v) => v > 0).length / weeks.length : 0;

    // Drawdown of the cumulative SOL P&L curve.
    let equity = 0;
    let peak = 0;
    let maxDrawdownSol = 0;
    for (const trade of ordered) {
      equity += trade.pnlSol;
      if (equity > peak) peak = equity;
      if (peak - equity > maxDrawdownSol) maxDrawdownSol = peak - equity;
    }
    const maxDrawdownPercent = peak > 0 ? (maxDrawdownSol / peak) * 100 : 0;

    const medianReturn = median(returns) ?? 0;

    let raw =
      consistency * 25 +
      clamp((winRate - 0.35) / 0.35) * 20 +
      clamp(medianReturn / 25) * 25 +
      clamp(1 - maxDrawdownPercent / 50) * 15 +
      clamp(trades.length / 60) * 15;

    const exclusions = [];
    if (totalPnl <= 0) {
      raw = Math.min(raw, 20);
      exclusions.push("Closed-trade history is not profitable.");
    }
    if (pnlExBest <= 0) {
      raw = Math.min(raw, 15);
      exclusions.push("Profit depends on a single trade.");
    } else if (bestTradeShare !== null && bestTradeShare > 0.6) {
      raw = Math.min(raw, 40);
      exclusions.push("More than 60% of profit came from one trade.");
    }

    const score = round(clamp(raw / 100) * 100);
    const confidence = round(clamp(trades.length / 50, 0.3, 1) * (mints.size >= 5 ? 1 : 0.85), 2);

    return {
      address: profile.address,
      status: "EVALUATED",
      score,
      grade: gradeFor(score),
      confidence,
      metrics: {
        ...baseMetrics,
        winRate: round(winRate * 100),
        medianReturnPercent: round(medianReturn),
        averageReturnPercent: round(mean(returns)),
        profitFactor: round(profitFactor),
        maxDrawdownPercent: round(maxDrawdownPercent),
        bestTradeShare: round(bestTradeShare === null ? null : bestTradeShare * 100),
        pnlExBestSol: round(pnlExBest, 6),
        consistencyPercent: round(consistency * 100),
      },
      exclusions,
    };
  }
}
