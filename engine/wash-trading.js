// Phase 3 wash-trading and wallet-cluster suspicion. Pure heuristics over
// explicitly supplied observations. Output is always "suspected", never
// "confirmed", and it can only lower a ranking or block a copy entry.

const finite = (value) => typeof value === "number" && Number.isFinite(value);
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export class WashTradingDetector {
  constructor(options = {}) {
    this.roundTripMs = Number.isFinite(options.roundTripMs) ? options.roundTripMs : 120000;
    this.priceTolerance = Number.isFinite(options.priceTolerance) ? options.priceTolerance : 0.02;
    this.minRoundTripUsd = Number.isFinite(options.minRoundTripUsd) ? options.minRoundTripUsd : 50;
    this.threshold = Number.isFinite(options.threshold) ? options.threshold : 0.5;
  }

  evaluate(observations = {}) {
    const address = observations.address ?? null;
    const trades = Array.isArray(observations.trades)
      ? observations.trades.filter(
          (trade) =>
            trade &&
            typeof trade.mint === "string" &&
            (trade.side === "BUY" || trade.side === "SELL") &&
            finite(trade.blockTime),
        )
      : [];

    const signals = [];

    // Round trips: buy then sell of the same mint inside the window at a
    // near-identical price. Classic volume padding.
    const byMint = new Map();
    for (const trade of [...trades].sort((a, b) => a.blockTime - b.blockTime)) {
      if (!byMint.has(trade.mint)) byMint.set(trade.mint, []);
      byMint.get(trade.mint).push(trade);
    }

    let roundTrips = 0;
    let dustRoundTrips = 0;
    for (const mintTrades of byMint.values()) {
      for (let i = 0; i < mintTrades.length; i += 1) {
        const buy = mintTrades[i];
        if (buy.side !== "BUY") continue;
        const sell = mintTrades.slice(i + 1).find((trade) => trade.side === "SELL");
        if (!sell) continue;
        if (sell.blockTime - buy.blockTime > this.roundTripMs) continue;
        const buyPrice = finite(buy.priceUsd) ? buy.priceUsd : null;
        const sellPrice = finite(sell.priceUsd) ? sell.priceUsd : null;
        const priceMove = buyPrice && sellPrice ? Math.abs(sellPrice - buyPrice) / buyPrice : 0;
        if (priceMove > this.priceTolerance) continue;
        roundTrips += 1;
        if (finite(buy.usdValue) && buy.usdValue < this.minRoundTripUsd) {
          dustRoundTrips += 1;
        }
      }
    }

    if (roundTrips > 0) {
      const ratio = trades.length ? roundTrips / trades.length : 0;
      signals.push({
        code: "ROUND_TRIPS",
        weight: 0.3,
        detail: `${roundTrips} buy/sell round trip(s) inside ${Math.round(
          this.roundTripMs / 1000,
        )}s.`,
      });
      if (ratio > 0.4) {
        signals.push({
          code: "CHURN",
          weight: 0.2,
          detail: `${Math.round(ratio * 100)}% of trades are quick round trips.`,
        });
      }
      if (dustRoundTrips > 0) {
        signals.push({
          code: "DUST_ROUND_TRIPS",
          weight: 0.15,
          detail: `${dustRoundTrips} round trip(s) below $${this.minRoundTripUsd}.`,
        });
      }
    }

    const cluster = observations.cluster ?? {};
    const clusterWallets = Array.isArray(cluster.wallets) ? cluster.wallets : [];
    const funders = clusterWallets
      .map((wallet) => wallet?.funder)
      .filter((funder) => typeof funder === "string" && funder);
    if (funders.length >= 2 && new Set(funders).size < funders.length) {
      signals.push({
        code: "SHARED_FUNDER",
        weight: 0.3,
        detail: "More than one cluster wallet was funded by the same address.",
      });
    }
    if (clusterWallets.length >= 3) {
      signals.push({
        code: "WALLET_CLUSTER",
        weight: 0.2,
        detail: `${clusterWallets.length} wallets trade together.`,
      });
    }

    const coTrades = Array.isArray(observations.coTrades) ? observations.coTrades : [];
    const coordinated = coTrades.filter(
      (entry) =>
        entry &&
        Number.isFinite(entry.walletCount) &&
        entry.walletCount >= 3 &&
        Number.isFinite(entry.windowMs) &&
        entry.windowMs <= 60000,
    );
    if (coordinated.length >= 2) {
      signals.push({
        code: "COORDINATED_BUYS",
        weight: 0.25,
        detail: `${coordinated.length} tokens bought by 3+ cluster wallets within 60s.`,
      });
    }

    const confidence = clamp(signals.reduce((sum, signal) => sum + signal.weight, 0));

    return {
      address,
      suspected: confidence >= this.threshold,
      confidence: Number(confidence.toFixed(2)),
      signals,
      trades: trades.length,
      roundTrips,
    };
  }
}
