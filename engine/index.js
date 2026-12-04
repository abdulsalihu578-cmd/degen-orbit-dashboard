import CONFIG from "./config.js";
import { PortfolioManager } from "./portfolio.js";
import { RiskEngine } from "./risk-engine.js";
import { TokenAnalyzer } from "./token-analyzer.js";
import { WalletRanker } from "./wallet-ranker.js";
import { MarketMonitor } from "./market-monitor.js";
import { SignalEngine } from "./signal-engine.js";
import { ExitEngine } from "./exit-engine.js";
import { TokenDiscovery } from "./token-discovery.js";

export { WalletScorer } from "./wallet-scorer.js";
export { WashTradingDetector } from "./wash-trading.js";
export { PaperLedger } from "./paper-ledger.js";
export { assessTokenSafety } from "./token-safety.js";
export { evaluateBuy, evaluateSell } from "./copy-decision.js";
export { CopyTradingOrchestrator } from "./copy-orchestrator.js";

export class DeejarhEngine {
  constructor(startingCapital = 1) {
    this.config = CONFIG;
    this.portfolio = new PortfolioManager(startingCapital);
    this.risk = new RiskEngine(startingCapital);
    this.tokens = new TokenAnalyzer();
    this.wallets = new WalletRanker();
    this.market = new MarketMonitor();
    this.signals = new SignalEngine();
    this.exits = new ExitEngine();
    this.discovery = new TokenDiscovery();
  }

  evaluateOpportunity(token, tradeAmount) {
    const analysis = this.tokens.analyze(token);

    const safety = this.risk.evaluateTrade({
      amountUSD: tradeAmount,
      liquidityUSD: token?.liquidityUSD,
      riskScore: analysis.riskScore
    });

    return {
      analysis,
      safety,
      approvedForPaperTrading:
        analysis.status === "INITIAL_PASS" && safety.approved
    };
  }

  getPortfolio() {
    return this.portfolio.getSummary();
  }

  emergencyStop() {
    this.portfolio.emergencyStop();
    this.risk.activateEmergencyStop();
  }
}
