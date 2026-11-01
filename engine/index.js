import CONFIG from "./config.js";
import { PortfolioManager } from "./portfolio.js";
import { RiskEngine } from "./risk-engine.js";
import { TokenAnalyzer } from "./token-analyzer.js";
import { WalletRanker } from "./wallet-ranker.js";
import { MarketMonitor } from "./market-monitor.js";

export class DeejarhEngine {
  constructor(startingCapital = 1000) {
    this.config = CONFIG;
    this.portfolio = new PortfolioManager(startingCapital);
    this.risk = new RiskEngine(startingCapital);
    this.tokens = new TokenAnalyzer();
    this.wallets = new WalletRanker();
    this.market = new MarketMonitor();
  }

  evaluateOpportunity(token, tradeAmount) {
    const tokenAnalysis = this.tokens.analyze(token);

    const riskCheck = this.risk.evaluateTrade({
      amountUSD: tradeAmount,
      liquidityUSD: token?.liquidityUSD,
      riskScore: tokenAnalysis.riskScore
    });

    return {
      tokenAnalysis,
      riskCheck,
      approvedForPaperTrading:
        tokenAnalysis.status === "INITIAL_PASS" &&
        riskCheck.approved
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
