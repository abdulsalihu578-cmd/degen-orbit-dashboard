// Phase 3 paper-trading ledger. Pure: it only records closed trades handed to
// it and derives metrics from those records. No I/O, no wallet, no signing.

const finite = (value) => typeof value === "number" && Number.isFinite(value);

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

// Max drawdown of the cumulative paper P&L curve, in USD and as a percentage
// of the peak equity reached along that curve.
export function maxDrawdown(records, startingCapital) {
  let equity = startingCapital;
  let peak = startingCapital;
  let maxUsd = 0;
  let maxPercent = 0;
  for (const record of records) {
    equity += record.pnlUsd;
    if (equity > peak) peak = equity;
    const drawdown = peak - equity;
    if (drawdown > maxUsd) maxUsd = drawdown;
    const percent = peak > 0 ? (drawdown / peak) * 100 : 0;
    if (percent > maxPercent) maxPercent = percent;
  }
  return { maxDrawdownUsd: round(maxUsd), maxDrawdownPercent: round(maxPercent) };
}

export class PaperLedger {
  constructor(startingCapital = 0) {
    this.startingCapital = finite(startingCapital) && startingCapital >= 0 ? startingCapital : 0;
    this.records = [];
  }

  record(trade) {
    if (!trade || typeof trade !== "object") {
      throw new Error("Invalid ledger record.");
    }

    const {
      tokenAddress,
      symbol = null,
      sourceWallet = null,
      amountUsd,
      entryPriceUsd,
      exitPriceUsd,
      pnlUsd,
      entryDelayMs = null,
      entryDriftPercent = null,
      slippagePercent = null,
      feesUsd = null,
      holdMs = null,
      exitReason = null,
      traderReturnPercent = null,
    } = trade;

    if (
      typeof tokenAddress !== "string" ||
      !tokenAddress ||
      !finite(amountUsd) ||
      amountUsd <= 0 ||
      !finite(entryPriceUsd) ||
      entryPriceUsd <= 0 ||
      !finite(exitPriceUsd) ||
      exitPriceUsd <= 0 ||
      !finite(pnlUsd)
    ) {
      throw new Error("Invalid ledger record.");
    }

    const returnPercent = finite(pnlUsd) && amountUsd > 0 ? (pnlUsd / amountUsd) * 100 : null;

    const record = {
      tokenAddress,
      symbol,
      sourceWallet,
      amountUsd,
      entryPriceUsd,
      exitPriceUsd,
      pnlUsd,
      returnPercent: round(returnPercent),
      entryDelayMs: finite(entryDelayMs) ? entryDelayMs : null,
      entryDriftPercent: finite(entryDriftPercent) ? round(entryDriftPercent) : null,
      slippagePercent: finite(slippagePercent) ? round(slippagePercent) : null,
      feesUsd: finite(feesUsd) ? feesUsd : null,
      holdMs: finite(holdMs) ? holdMs : null,
      exitReason,
      traderReturnPercent: finite(traderReturnPercent) ? round(traderReturnPercent) : null,
      closedAt: finite(trade.closedAt) ? trade.closedAt : Date.now(),
    };

    this.records.push(record);
    return record;
  }

  // Copy fidelity compares our realised return with the tracked trader's return
  // on the same trade. It is only computed for records that carry both numbers.
  summary() {
    const records = this.records;
    const pnls = records.map((r) => r.pnlUsd);
    const returns = records.map((r) => r.returnPercent).filter(finite);
    const wins = records.filter((r) => r.pnlUsd > 0);
    const losses = records.filter((r) => r.pnlUsd < 0);
    const grossWin = wins.reduce((sum, r) => sum + r.pnlUsd, 0);
    const grossLoss = Math.abs(losses.reduce((sum, r) => sum + r.pnlUsd, 0));
    const drawdown = maxDrawdown(records, this.startingCapital);

    const fidelity = records
      .filter((r) => finite(r.returnPercent) && finite(r.traderReturnPercent))
      .map((r) => r.returnPercent - r.traderReturnPercent);
    const delays = records.map((r) => r.entryDelayMs).filter(finite);
    const drifts = records.map((r) => r.entryDriftPercent).filter(finite);

    return {
      trades: records.length,
      wins: wins.length,
      losses: losses.length,
      winRate: records.length ? round((wins.length / records.length) * 100) : null,
      netPnlUsd: round(pnls.reduce((sum, v) => sum + v, 0)),
      grossWinUsd: round(grossWin),
      grossLossUsd: round(grossLoss),
      profitFactor: grossLoss > 0 ? round(grossWin / grossLoss) : null,
      averageReturnPercent: round(mean(returns)),
      medianReturnPercent: round(median(returns)),
      averageEntryDelayMs: delays.length ? Math.round(mean(delays)) : null,
      averageEntryDriftPercent: round(mean(drifts)),
      copyFidelityPercent: fidelity.length ? round(mean(fidelity)) : null,
      fidelitySamples: fidelity.length,
      ...drawdown,
      equityUsd: round(this.startingCapital + pnls.reduce((sum, v) => sum + v, 0)),
    };
  }

  // Ranking accuracy: did higher-ranked traders actually produce better paper
  // results? Grouped by the grade recorded at entry time.
  byTrader() {
    const groups = new Map();
    for (const record of this.records) {
      const key = record.sourceWallet ?? "unknown";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(record);
    }
    return [...groups.entries()]
      .map(([address, records]) => ({
        address,
        trades: records.length,
        netPnlUsd: round(records.reduce((sum, r) => sum + r.pnlUsd, 0)),
        averageReturnPercent: round(mean(records.map((r) => r.returnPercent).filter(finite))),
        winRate: round((records.filter((r) => r.pnlUsd > 0).length / records.length) * 100),
      }))
      .sort((a, b) => (b.netPnlUsd ?? 0) - (a.netPnlUsd ?? 0));
  }
}
