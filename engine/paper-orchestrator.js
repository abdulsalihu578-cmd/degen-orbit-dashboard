import CONFIG from "./config.js";
import { assessFreshness } from "./freshness.js";
import { PortfolioManager } from "./portfolio.js";
import { PaperExecutor } from "./paper-executor.js";
import { RiskEngine } from "./risk-engine.js";
import { SignalEngine } from "./signal-engine.js";
import { TokenAnalyzer } from "./token-analyzer.js";

export { assessFreshness };

const MODE = "PAPER_TRADING";

// Paper-trading orchestrator: one pass over a market snapshot, per-token
// decisions, no wallet, no signing, no live execution.
export class PaperTradingEngine {
  constructor({
    startingCapital = 1,
    analyzer = new TokenAnalyzer(),
    signals = new SignalEngine(),
    risk = new RiskEngine(startingCapital),
    portfolio = new PortfolioManager(startingCapital),
    executor = new PaperExecutor(portfolio)
  } = {}) {
    this.startingCapital = startingCapital;
    this.analyzer = analyzer;
    this.signals = signals;
    this.risk = risk;
    this.portfolio = portfolio;
    this.executor = executor;
  }

  assertPaperOnly() {
    if (CONFIG.mode !== MODE || CONFIG.liveTrading !== false) {
      throw new Error("Only PAPER_TRADING mode is supported. Live trading is disabled.");
    }
  }

  runCycle(feed, { now = Date.now(), tradeAmountUSD } = {}) {
    this.assertPaperOnly();

    const freshness = assessFreshness(feed?.dataAsOf ?? null, now);
    const tokens = Array.isArray(feed?.tokens) ? feed.tokens : [];
    const live = feed?.source === "LIVE";
    const stale = !live || !freshness.fresh;
    const context = { live, stale, freshness, tradeAmountUSD };

    const decisions = tokens.map((tick) => this.evaluateTick(tick, context));

    // Price refreshes keep unrealised P&L honest, but never open or close
    // anything: exits are not automated in this phase, stale data included.
    if (!stale) this.refreshPrices(tokens);

    const opened = decisions.filter((decision) => decision.opened).length;

    return {
      mode: MODE,
      liveTrading: false,
      source: live ? "LIVE" : "DEMO",
      dataAsOf: feed?.dataAsOf ?? null,
      freshness,
      stale,
      staleReason: stale
        ? (!live ? feed?.staleReason ?? "Live market data unavailable." : freshness.reason)
        : null,
      processed: tokens.length,
      opened,
      blocked: decisions.length - opened,
      decisions,
      portfolio: this.portfolio.getSummary()
    };
  }

  evaluateTick(tick, context) {
    const base = {
      tokenAddress: tick?.tokenAddress ?? null,
      symbol: tick?.symbol ?? null,
      freshness: context.freshness.state,
      unverifiedFields: tick?.risk?.unverified ?? []
    };
    const block = (reason, extra = {}) => ({
      ...base,
      signal: extra.signal ?? "BLOCKED",
      approved: false,
      opened: false,
      reason,
      ...extra
    });

    if (!context.live) return block("DEMO_DATA");
    if (!context.freshness.fresh) {
      return block("STALE_DATA", { ageMs: context.freshness.ageMs });
    }
    if (!tick?.tokenAddress) return block("INVALID_TOKEN");
    if (this.portfolio.positions.has(tick.tokenAddress)) {
      return block("DUPLICATE_POSITION");
    }

    const analysis = this.analyzer.analyze(tick);

    if (analysis.status === "UNVERIFIED" || !Number.isFinite(analysis.riskScore)) {
      return block("UNVERIFIED_RISK", { warnings: analysis.warnings });
    }

    const signal = this.signals.evaluate({
      ...tick,
      riskScore: analysis.riskScore
    });

    if (signal.signal !== "PAPER_BUY_CANDIDATE") {
      return block(`SIGNAL_${signal.signal}`, {
        signal: signal.signal,
        warnings: analysis.warnings,
        detail: signal.reason
      });
    }

    const amountUSD =
      Number.isFinite(context.tradeAmountUSD) && context.tradeAmountUSD > 0
        ? context.tradeAmountUSD
        : this.startingCapital * CONFIG.risk.maxTradeRiskPercent / 100;

    const safety = this.risk.evaluateTrade({
      amountUSD,
      liquidityUSD: tick.liquidityUSD,
      riskScore: analysis.riskScore
    });

    if (!safety.approved) {
      return block("RISK_REJECTED", {
        signal: signal.signal,
        reasons: safety.reasons,
        warnings: analysis.warnings
      });
    }

    try {
      const position = this.executor.buy(
        tick.tokenAddress,
        amountUSD,
        tick.priceUSD
      );
      return {
        ...base,
        signal: signal.signal,
        approved: true,
        opened: true,
        reason: "OPENED",
        amountUSD,
        positionId: position.id,
        warnings: analysis.warnings
      };
    } catch (error) {
      return block("EXECUTION_REJECTED", {
        signal: signal.signal,
        detail: error instanceof Error ? error.message : String(error)
      });
    }
  }

  refreshPrices(tokens) {
    for (const tick of tokens) {
      if (!tick?.tokenAddress || !this.portfolio.positions.has(tick.tokenAddress)) continue;
      if (!Number.isFinite(tick.priceUSD) || tick.priceUSD <= 0) continue;
      this.portfolio.updatePrice(tick.tokenAddress, tick.priceUSD);
    }
  }
}
