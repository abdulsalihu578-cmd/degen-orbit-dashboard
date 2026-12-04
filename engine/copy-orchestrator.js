// Phase 3 copy-trading orchestrator. One pass over detected trader events:
// investigate, decide independently, open or close a PAPER position, record the
// outcome. No wallet, no signing, no live execution — asserted on entry.

import CONFIG from "./config.js";
import { PortfolioManager } from "./portfolio.js";
import { PaperExecutor } from "./paper-executor.js";
import { RiskEngine } from "./risk-engine.js";
import { SignalEngine } from "./signal-engine.js";
import { ExitEngine } from "./exit-engine.js";
import { PositionSizer } from "./position-sizer.js";
import { WalletScorer } from "./wallet-scorer.js";
import { WashTradingDetector } from "./wash-trading.js";
import { PaperLedger } from "./paper-ledger.js";
import { evaluateBuy, evaluateSell } from "./copy-decision.js";

const MODE = "PAPER_TRADING";

export class CopyTradingOrchestrator {
  constructor({
    startingCapital = 1000,
    scorer = new WalletScorer(),
    wash = new WashTradingDetector(),
    ledger = new PaperLedger(startingCapital),
    portfolio = new PortfolioManager(startingCapital),
    executor = new PaperExecutor(portfolio),
    risk = new RiskEngine(startingCapital),
    signals = new SignalEngine(),
    exits = new ExitEngine(),
    sizer = new PositionSizer(),
    limits = {},
  } = {}) {
    this.startingCapital = startingCapital;
    this.scorer = scorer;
    this.wash = wash;
    this.ledger = ledger;
    this.portfolio = portfolio;
    this.executor = executor;
    this.risk = risk;
    this.signals = signals;
    this.exits = exits;
    this.sizer = sizer;
    this.limits = {
      minTraderScore: CONFIG.smartMoney.minTraderScore,
      minTraderConfidence: CONFIG.smartMoney.minTraderConfidence,
      maxEntryLagSeconds: CONFIG.smartMoney.maxEntryLagSeconds,
      maxEntryDriftPercent: CONFIG.smartMoney.maxEntryDriftPercent,
      maxEstimatedRoundTripCostPercent: CONFIG.smartMoney.maxEstimatedRoundTripCostPercent,
      ...limits,
    };
    this.cooldowns = new Map();
  }

  assertPaperOnly() {
    if (CONFIG.mode !== MODE || CONFIG.liveTrading !== false) {
      throw new Error("Only PAPER_TRADING mode is supported. Live trading is disabled.");
    }
  }

  // traders:  [{ address, label?, closedTrades: [...] }]
  // events:   [{ wallet, mint, symbol?, side, signature, blockTime, tokenAmount, solAmount, priceSolPerToken, fullExit? }]
  // investigations: { [mint]: Investigation }
  // markets:  { [mint]: { priceUSD, liquidityUSD, liquidityChange5m } }
  runCycle({
    now = Date.now(),
    traders = [],
    events = [],
    investigations = {},
    markets = {},
    washByWallet = {},
  } = {}) {
    this.assertPaperOnly();

    const ranked = traders.map((profile) => ({
      ...this.scorer.score(profile),
      label: profile?.label ?? null,
    }));
    const scores = new Map(ranked.map((entry) => [entry.address, entry]));

    const decisions = [];
    const ordered = [...events].sort((a, b) => (a.blockTime ?? 0) - (b.blockTime ?? 0));

    for (const event of ordered) {
      const base = {
        wallet: event?.wallet ?? null,
        mint: event?.mint ?? null,
        symbol: event?.symbol ?? null,
        side: event?.side ?? null,
        signature: event?.signature ?? null,
        blockTime: event?.blockTime ?? null,
      };

      if (!base.wallet || !base.mint || !base.signature) {
        decisions.push({ ...base, action: "IGNORE", reasons: ["INVALID_EVENT"] });
        continue;
      }

      if (base.side === "BUY") {
        decisions.push(
          this.handleBuy(event, {
            now,
            score: scores.get(base.wallet) ?? null,
            wash: washByWallet[base.wallet] ?? null,
            investigation: investigations[base.mint] ?? null,
          }),
        );
      } else if (base.side === "SELL") {
        decisions.push(this.handleSell(event, { now, markets }));
      } else {
        decisions.push({ ...base, action: "IGNORE", reasons: ["UNKNOWN_SIDE"] });
      }
    }

    this.refreshPrices(markets);
    const autoClosed = this.runAutoExits({ now, markets });

    return {
      mode: MODE,
      liveTrading: false,
      traders: ranked,
      decisions,
      opened: decisions.filter((d) => d.opened).length,
      closed: decisions.filter((d) => d.closed).length + autoClosed.length,
      autoClosed,
      portfolio: this.portfolio.getSummary(),
      ledger: this.ledger.summary(),
      byTrader: this.ledger.byTrader(),
    };
  }

  handleBuy(event, { now, score, wash, investigation }) {
    const base = this.decisionBase(event);
    const amountPlan = this.sizePosition();

    if (!investigation) {
      return {
        ...base,
        action: "SKIP",
        opened: false,
        reasons: ["NO_INVESTIGATION"],
        amountUSD: amountPlan.amountUSD,
      };
    }

    const safety = investigation.safety;
    const tick = {
      ...(investigation.tick ?? {}),
      riskScore: safety?.riskScore ?? null,
    };
    const signal = this.signals.evaluate(tick);
    const risk = this.risk.evaluateTrade({
      amountUSD: amountPlan.amountUSD,
      liquidityUSD: tick.liquidityUSD,
      riskScore: safety?.riskScore,
    });

    const decision = evaluateBuy(
      {
        trader: score,
        wash,
        investigation,
        signal,
        risk,
        position: {
          hasOpen: this.portfolio.positions.has(event.mint),
          cooldownActive: this.isCoolingDown(event.mint, now),
        },
      },
      this.limits,
    );

    const record = {
      ...base,
      action: decision.action,
      opened: false,
      reasons: decision.reasons,
      gates: decision.gates,
      amountUSD: amountPlan.amountUSD,
      signal: signal.signal,
      riskScore: safety?.riskScore ?? null,
      safetyBlockers: safety?.blockers?.map((b) => b.code) ?? [],
      unverified: safety?.unverified ?? [],
      entry: investigation.entry,
      traderScore: score?.score ?? null,
      traderGrade: score?.grade ?? null,
    };

    if (decision.action !== "BUY") return record;

    try {
      const position = this.executor.buy(event.mint, amountPlan.amountUSD, tick.priceUSD, {
        sourceWallet: event.wallet,
        symbol: event.symbol ?? null,
        traderSignature: event.signature,
        traderBlockTime: event.blockTime ?? null,
        traderPriceSolPerToken: event.priceSolPerToken ?? null,
        detectionLagMs: Number.isFinite(investigation.entry?.lagSeconds)
          ? investigation.entry.lagSeconds * 1000
          : null,
        entryDriftPercent: investigation.entry?.driftPercent ?? null,
        slippagePercent: investigation.entry?.slippageEstimatePercent ?? null,
        riskScore: safety?.riskScore ?? null,
        traderScore: score?.score ?? null,
        traderGrade: score?.grade ?? null,
        copied: false,
      });

      return {
        ...record,
        opened: true,
        positionId: position.id,
        entryPriceUSD: position.entryPrice,
      };
    } catch (error) {
      return {
        ...record,
        action: "SKIP",
        reasons: ["EXECUTION_REJECTED"],
        detail: error instanceof Error ? error.message : String(error),
      };
    }
  }

  handleSell(event, { now, markets }) {
    const base = this.decisionBase(event);
    const position = this.portfolio.positions.get(event.mint);

    if (!position) {
      return { ...base, action: "IGNORE", closed: false, reasons: ["NO_POSITION"] };
    }

    const market = markets[event.mint] ?? null;
    const currentPrice = this.priceFor(event.mint, markets);
    if (Number.isFinite(currentPrice) && currentPrice > 0) {
      this.portfolio.updatePrice(event.mint, currentPrice);
    }

    const exit = this.evaluateExit(position, market);
    const decision = evaluateSell({
      position: { ...position, profitPercent: this.profitPercent(position) },
      exit,
      traderExit: {
        seen: true,
        fullExit: event.fullExit === true,
        liquidityDropPercent: Number.isFinite(market?.liquidityChange5m)
          ? market.liquidityChange5m
          : null,
      },
    });

    const record = {
      ...base,
      action: decision.action,
      closed: false,
      reasons: decision.reasons,
      exitRule: exit.action,
      profitPercent: this.profitPercent(position),
    };

    if (decision.action !== "CLOSE" && decision.action !== "EMERGENCY_CLOSE") {
      return record;
    }

    return { ...record, ...this.closePosition(event.mint, decision.reason, now) };
  }

  runAutoExits({ now, markets }) {
    const closed = [];
    for (const mint of [...this.portfolio.positions.keys()]) {
      const position = this.portfolio.positions.get(mint);
      const market = markets[mint] ?? null;
      const currentPrice = this.priceFor(mint, markets);
      if (Number.isFinite(currentPrice) && currentPrice > 0) {
        this.portfolio.updatePrice(mint, currentPrice);
      }

      const exit = this.evaluateExit(position, market);
      const decision = evaluateSell({
        position: { ...position, profitPercent: this.profitPercent(position) },
        exit,
        traderExit: null,
      });

      if (decision.action !== "CLOSE" && decision.action !== "EMERGENCY_CLOSE") continue;
      closed.push({
        tokenAddress: mint,
        action: decision.action,
        reasons: decision.reasons,
        ...this.closePosition(mint, decision.reason, now),
      });
    }
    return closed;
  }

  // ExitEngine stays the authority when 5-minute liquidity change is known.
  // Without it, a clearly labelled price-only stop/target keeps paper positions
  // from being stranded — it never invents a liquidity observation.
  evaluateExit(position, market) {
    // ExitEngine needs a verified sellability flag and a 5-minute liquidity
    // change. Without both, a price-only stop/target is used instead of
    // pretending we know more than we do.
    if (
      market &&
      Number.isFinite(market.liquidityChange5m) &&
      market.sellabilityVerified === true
    ) {
      return this.exits.evaluate(position, market);
    }

    const change = this.profitPercent(position);
    const stopLoss = Number.isFinite(position.stopLossPercent) ? position.stopLossPercent : 10;
    const takeProfit = Number.isFinite(position.takeProfitPercent)
      ? position.takeProfitPercent
      : 20;

    if (change !== null && change <= -stopLoss) {
      return { action: "SELL_SIGNAL", reason: "Stop-loss threshold reached (price only)." };
    }
    if (change !== null && change >= takeProfit) {
      return { action: "SELL_SIGNAL", reason: "Take-profit threshold reached (price only)." };
    }
    return { action: "HOLD", reason: "Exit thresholds not reached (price only)." };
  }

  closePosition(mint, reason, now) {
    const position = this.portfolio.positions.get(mint);
    if (!position) return { closed: false, reasons: ["NO_POSITION"] };

    const exitPrice = position.currentPrice;
    const result = this.executor.sell(mint);
    this.cooldowns.set(mint, now);

    const meta = position.meta ?? {};
    const record = this.ledger.record({
      tokenAddress: mint,
      symbol: meta.symbol ?? null,
      sourceWallet: meta.sourceWallet ?? null,
      amountUsd: position.amountUSD,
      entryPriceUsd: position.entryPrice,
      exitPriceUsd: exitPrice,
      pnlUsd: result.profitLoss,
      entryDelayMs: meta.detectionLagMs ?? null,
      entryDriftPercent: meta.entryDriftPercent ?? null,
      slippagePercent: meta.slippagePercent ?? null,
      feesUsd: result.feesUSD,
      holdMs:
        Number.isFinite(position.openedAt) && Number.isFinite(now)
          ? Math.max(0, now - position.openedAt)
          : null,
      exitReason: reason,
      closedAt: now,
    });

    return {
      closed: true,
      tokenAddress: mint,
      exitPriceUSD: exitPrice,
      profitLossUSD: result.profitLoss,
      feesUSD: result.feesUSD,
      exitReason: reason,
      ledgerRecord: record,
    };
  }

  refreshPrices(markets) {
    for (const mint of this.portfolio.positions.keys()) {
      const price = this.priceFor(mint, markets);
      if (!Number.isFinite(price) || price <= 0) continue;
      this.portfolio.updatePrice(mint, price);
    }
  }

  priceFor(mint, markets) {
    const price = markets?.[mint]?.priceUSD;
    return Number.isFinite(price) && price > 0 ? price : null;
  }

  profitPercent(position) {
    if (!position || !Number.isFinite(position.entryPrice) || position.entryPrice <= 0) {
      return null;
    }
    if (!Number.isFinite(position.currentPrice) || position.currentPrice <= 0) return null;
    return ((position.currentPrice - position.entryPrice) / position.entryPrice) * 100;
  }

  sizePosition() {
    const summary = this.portfolio.getSummary();
    try {
      return this.sizer.calculate({
        portfolioValue: summary.totalEquity,
        availableCash: summary.cash,
        allocationPercent: CONFIG.smartMoney.allocationPercent,
        maxAllocationPercent: CONFIG.risk.maxTradeRiskPercent,
      });
    } catch {
      return { amountUSD: 0, allocationPercent: 0 };
    }
  }

  isCoolingDown(mint, now) {
    const closedAt = this.cooldowns.get(mint);
    if (!Number.isFinite(closedAt)) return false;
    return now - closedAt < CONFIG.smartMoney.tokenCooldownMs;
  }

  decisionBase(event) {
    return {
      wallet: event?.wallet ?? null,
      mint: event?.mint ?? null,
      symbol: event?.symbol ?? null,
      side: event?.side ?? null,
      signature: event?.signature ?? null,
      blockTime: event?.blockTime ?? null,
    };
  }
}
