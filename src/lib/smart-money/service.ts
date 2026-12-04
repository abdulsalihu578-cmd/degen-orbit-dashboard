// Server-only Phase 3 orchestration: poll watched wallets, investigate detected
// buys, let the copy engine decide, and assemble the dashboard snapshot.
// Paper trading only — the engine asserts that on every cycle.

import CONFIG from "../../../engine/config.js";
import { CopyTradingOrchestrator } from "../../../engine/copy-orchestrator.js";
import { WashTradingDetector } from "../../../engine/wash-trading.js";
import type {
  CopyCycleResult,
  CopyDecisionRecord,
  CopyMarket,
} from "../../../engine/copy-orchestrator.js";
import type { CopyInvestigation } from "../../../engine/copy-decision.js";
import { trackedWallets } from "@/lib/mock-data";
import { readServerEnv } from "../market-data/http";
import { fetchTokenByAddress } from "../market-data/dexscreener";
import { loadLiveMarket } from "../market-data/server";
import { estimateMonthlyCredits, type CreditMeter } from "./credits";
import { investigateToken } from "./investigator";
import {
  getParsedTransaction,
  heliusConfigured,
  listSignatures,
  parseWalletSwap,
  signerWallets,
  type SignatureInfo,
} from "./providers/helius";
import { SmartMoneyStore } from "./store";
import type {
  OpportunityView,
  SmartMoneySnapshot,
  TraderTrade,
  TraderView,
  TradeView,
} from "./types";

const PARSE_BUDGET_PER_CYCLE = 25;
const MAX_TRADES_SHOWN = 30;
const MAX_OPPORTUNITIES_SHOWN = 50;
const LIQUIDITY_WINDOW_MS = 5 * 60 * 1000;

let store: SmartMoneyStore | null = null;
let engine: CopyTradingOrchestrator | null = null;
let lastSnapshot: SmartMoneySnapshot | null = null;
let lastCycleAt = 0;

const pendingSignatures = new Map<string, SignatureInfo[]>();
const liquiditySamples = new Map<string, { at: number; value: number }[]>();
const washDetector = new WashTradingDetector();

function describe(error: unknown): string {
  return error instanceof Error ? error.message : "Smart-money data unavailable.";
}

function startingCapital(): number {
  const raw = Number(readServerEnv("SMART_MONEY_STARTING_CAPITAL") ?? 1000);
  return Number.isFinite(raw) && raw > 0 ? raw : 1000;
}

function getStore(): SmartMoneyStore {
  if (!store) store = new SmartMoneyStore({ startingCapital: startingCapital() });
  return store;
}

function replayPortfolio(orchestrator: CopyTradingOrchestrator, s: SmartMoneyStore) {
  for (const event of s.portfolioEvents) {
    try {
      if (event.t === "paper-open") {
        orchestrator.portfolio.openPosition(
          event.mint,
          event.amountUSD,
          event.entryPrice,
          event.meta,
        );
      } else {
        if (!orchestrator.portfolio.positions.has(event.mint)) continue;
        orchestrator.portfolio.updatePrice(event.mint, event.exitPrice);
        orchestrator.portfolio.closePosition(event.mint);
      }
    } catch {
      // A replay row that no longer fits (cash or exposure limits) is skipped.
    }
  }
}

function getEngine(s: SmartMoneyStore): CopyTradingOrchestrator {
  if (!engine) {
    engine = new CopyTradingOrchestrator({
      startingCapital: s.ledger.startingCapital,
      ledger: s.ledger,
    });
    replayPortfolio(engine, s);
  }
  return engine;
}

// ---- liquidity history (for the exit engine) -------------------------------

function recordLiquidity(mint: string, value: number, now: number) {
  if (!Number.isFinite(value) || value <= 0) return;
  const samples = liquiditySamples.get(mint) ?? [];
  samples.push({ at: now, value });
  if (samples.length > 60) samples.splice(0, samples.length - 60);
  liquiditySamples.set(mint, samples);
}

function liquidityChange(mint: string, now: number): number | null {
  const samples = liquiditySamples.get(mint);
  if (!samples || samples.length < 2) return null;
  const current = samples[samples.length - 1];
  if (!current) return null;
  const older = [...samples].reverse().find((sample) => now - sample.at >= LIQUIDITY_WINDOW_MS);
  if (!older || older.value <= 0) return null;
  return ((current.value - older.value) / older.value) * 100;
}

// ---- polling ---------------------------------------------------------------

async function collectEvents(
  s: SmartMoneyStore,
  meter: CreditMeter,
  now: number,
): Promise<TraderTrade[]> {
  for (const entry of s.watchlist.values()) {
    const book = s.book(entry.address);
    const firstPoll = book.lastPolledAt === null;
    try {
      const signatures = await listSignatures(
        entry.address,
        firstPoll ? CONFIG.smartMoney.backfillSignatures : 20,
        meter,
      );
      const queue = pendingSignatures.get(entry.address) ?? [];
      const known = new Set(queue.map((sig) => sig.signature));
      for (const sig of signatures) {
        if (sig.err || sig.blockTime === null) continue;
        if (s.hasSignature(sig.signature) || known.has(sig.signature)) continue;
        queue.push(sig);
        known.add(sig.signature);
      }
      queue.sort((a, b) => b.slot - a.slot);
      pendingSignatures.set(entry.address, queue);
      s.markPolled(entry.address, now, null);
    } catch (error) {
      s.markPolled(entry.address, now, describe(error));
    }
  }

  // One shared parse budget per cycle keeps the free-tier request rate sane.
  const events: TraderTrade[] = [];
  let budget = PARSE_BUDGET_PER_CYCLE;
  const ordered = [...pendingSignatures.entries()].sort(
    (a, b) => (b[1][0]?.slot ?? 0) - (a[1][0]?.slot ?? 0),
  );

  for (const [wallet, queue] of ordered) {
    while (budget > 0 && queue.length > 0) {
      const next = queue[0];
      if (!next) break;
      if (s.hasSignature(next.signature)) {
        queue.shift();
        continue;
      }
      try {
        const tx = await getParsedTransaction(next.signature, meter);
        const trade = parseWalletSwap(tx, wallet, {
          signature: next.signature,
          slot: next.slot,
        });
        if (trade) {
          const result = s.recordTrade(trade);
          if (result.status === "APPLIED" || result.status === "UNMATCHED_SELL") {
            events.push(trade);
          }
        }
        s.recordSignature(wallet, next.signature);
        queue.shift();
        budget -= 1;
      } catch (error) {
        s.markPolled(wallet, now, describe(error));
        break;
      }
    }
  }

  return events;
}

// ---- discovery -------------------------------------------------------------

async function discoverWallets(
  s: SmartMoneyStore,
  tokens: { address?: string; volume24h: number }[],
  meter: CreditMeter,
  now: number,
) {
  if (now - s.lastDiscoveryAt < CONFIG.smartMoney.discoveryIntervalMs) return;
  if (s.watchlist.size >= CONFIG.smartMoney.maxWallets) return;
  s.lastDiscoveryAt = now;

  const busiest = [...tokens].sort((a, b) => b.volume24h - a.volume24h)[0];
  if (!busiest?.address) return;

  try {
    const signatures = await listSignatures(
      busiest.address,
      CONFIG.smartMoney.discoverySignatures,
      meter,
    );
    const seen = new Set<string>();
    let added = 0;

    for (const sig of signatures) {
      if (added >= CONFIG.smartMoney.maxCandidatesPerCycle) break;
      if (sig.err) continue;
      const tx = await getParsedTransaction(sig.signature, meter);
      for (const wallet of signerWallets(tx)) {
        if (added >= CONFIG.smartMoney.maxCandidatesPerCycle) break;
        if (seen.has(wallet) || s.isWatched(wallet)) continue;
        seen.add(wallet);
        if (s.watchlist.size >= CONFIG.smartMoney.maxWallets) break;
        // Watching is not following: the buy gate still requires a ranked,
        // unsuspected trader before any paper position is opened.
        s.addWatch(wallet, null, "DISCOVERED");
        added += 1;
      }
    }
  } catch {
    // Discovery is best effort; the next interval tries again.
  }
}

// ---- snapshot --------------------------------------------------------------

function traderViews(
  result: CopyCycleResult,
  s: SmartMoneyStore,
  washByWallet: Record<string, ReturnType<WashTradingDetector["evaluate"]>>,
): TraderView[] {
  const views = result.traders.map((trader): TraderView => {
    const entry = s.watchlist.get(trader.address);
    const wash = washByWallet[trader.address];
    const book = s.books.get(trader.address);
    const last = book?.closed.length ? book.closed[book.closed.length - 1] : undefined;
    return {
      address: trader.address,
      label: trader.label ?? entry?.label ?? null,
      source: entry?.source ?? "MANUAL",
      status: trader.status,
      score: trader.score,
      grade: trader.grade,
      confidence: trader.confidence,
      metrics: {
        trades: trader.metrics.trades,
        distinctMints: trader.metrics.distinctMints,
        historyDays: trader.metrics.historyDays,
        winRate: trader.metrics.winRate,
        medianReturnPercent: trader.metrics.medianReturnPercent,
        profitFactor: trader.metrics.profitFactor,
        maxDrawdownPercent: trader.metrics.maxDrawdownPercent,
        bestTradeShare: trader.metrics.bestTradeShare,
        consistencyPercent: trader.metrics.consistencyPercent ?? null,
      },
      exclusions: trader.exclusions,
      suspected: wash?.suspected ?? false,
      suspicionConfidence: wash?.confidence ?? 0,
      suspicionSignals: wash?.signals.map((signal) => signal.code) ?? [],
      lastTradeAt: last?.closedAt ?? null,
    };
  });

  return views.sort((a, b) => {
    if (a.score === null && b.score === null) return 0;
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return b.score - a.score;
  });
}

function tradeViews(
  s: SmartMoneyStore,
  symbols: Map<string, string>,
  solPrice: number | null,
): TradeView[] {
  const rows: TradeView[] = [];
  for (const book of s.books.values()) {
    const label = s.watchlist.get(book.wallet)?.label ?? null;
    for (const trade of book.recent) {
      rows.push({
        wallet: book.wallet,
        label,
        mint: trade.mint,
        symbol: symbols.get(trade.mint) ?? null,
        side: trade.side,
        signature: trade.signature,
        blockTime: trade.blockTime,
        tokenAmount: trade.tokenAmount,
        solAmount: trade.solAmount,
        priceSolPerToken: trade.priceSolPerToken,
        // USD is a display estimate at the current SOL price, never history.
        usdValue: solPrice && solPrice > 0 ? trade.solAmount * solPrice : null,
      });
    }
  }
  return rows.sort((a, b) => b.blockTime - a.blockTime).slice(0, MAX_TRADES_SHOWN);
}

function opportunityView(
  decision: CopyDecisionRecord,
  s: SmartMoneyStore,
  at: number,
): OpportunityView {
  const entry = decision.entry;
  return {
    at,
    wallet: decision.wallet,
    walletLabel: decision.wallet ? (s.watchlist.get(decision.wallet)?.label ?? null) : null,
    mint: decision.mint ?? "",
    symbol: decision.symbol ?? null,
    side: decision.side,
    signature: decision.signature,
    action: decision.action,
    reasons: decision.reasons ?? [],
    gates: decision.gates ?? [],
    amountUSD: decision.amountUSD ?? null,
    signal: decision.signal ?? null,
    riskScore: decision.riskScore ?? null,
    safetyBlockers: decision.safetyBlockers ?? [],
    unverified: decision.unverified ?? [],
    entry: entry
      ? {
          lagSeconds: entry.lagSeconds,
          driftPercent: entry.driftPercent,
          slippageEstimatePercent: entry.slippageEstimatePercent,
          roundTripCostPercent: entry.roundTripCostPercent,
        }
      : null,
    traderScore: decision.traderScore ?? null,
    traderGrade: decision.traderGrade ?? null,
    opened: decision.opened === true,
    closed: decision.closed === true,
    exitReason: decision.exitReason ?? null,
    profitLossUSD: decision.profitLossUSD ?? null,
  };
}

function creditView(s: SmartMoneyStore) {
  const snapshot = s.credits.snapshot();
  const estimate = estimateMonthlyCredits({
    wallets: Math.max(1, s.watchlist.size),
    pollIntervalMs: CONFIG.smartMoney.pollIntervalMs,
  });
  return {
    ...snapshot,
    monthlyEstimate: estimate.total,
    breakdown: estimate.breakdown,
  };
}

function emptyPerformance(s: SmartMoneyStore) {
  return {
    trades: 0,
    wins: 0,
    losses: 0,
    winRate: null,
    netPnlUsd: 0,
    profitFactor: null,
    averageReturnPercent: null,
    medianReturnPercent: null,
    averageEntryDelayMs: null,
    averageEntryDriftPercent: null,
    copyFidelityPercent: null,
    fidelitySamples: 0,
    maxDrawdownUsd: 0,
    maxDrawdownPercent: 0,
    equityUsd: s.ledger.startingCapital,
    byTrader: [],
  };
}

function emptySnapshot(s: SmartMoneyStore, reason: string): SmartMoneySnapshot {
  const now = Date.now();
  return {
    source: "DEMO",
    updatedAt: new Date(now).toISOString(),
    reason,
    mode: "PAPER_TRADING",
    liveTrading: false,
    paperStartingCapital: s.ledger.startingCapital,
    watchlist: [...s.watchlist.values()],
    maxWallets: CONFIG.smartMoney.maxWallets,
    traders: (s.watchlist.size > 0
      ? [...s.watchlist.values()].map((entry) => ({
          address: entry.address,
          label: entry.label
        }))
      : trackedWallets.map((wallet) => ({
          address: wallet.address,
          label: `${wallet.label} (sample)`
        }))
    ).map((wallet) => ({
      address: wallet.address,
      label: wallet.label,
      source: "MANUAL" as const,
      status: "INSUFFICIENT_DATA" as const,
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
      },
      exclusions: ["No verified on-chain history — sample address only."],
      suspected: false,
      suspicionConfidence: 0,
      suspicionSignals: [],
      lastTradeAt: null,
    })),
    trades: [],
    opportunities: [],
    performance: emptyPerformance(s),
    portfolio: {
      cash: s.ledger.startingCapital,
      openPositions: 0,
      totalEquity: s.ledger.startingCapital,
      realizedPnL: 0,
      unrealizedPnL: 0,
      positions: [],
    },
    credits: creditView(s),
    provider: { name: "Helius", configured: heliusConfigured() },
    nextPollAt: null,
  };
}

// ---- cycle -----------------------------------------------------------------

async function runCycle(s: SmartMoneyStore, now: number): Promise<SmartMoneySnapshot> {
  const meter = s.credits;
  const market = await loadLiveMarket();
  const live = market.source === "LIVE";
  const tokens = live ? market.tokens : [];
  const solPrice = live ? market.market.solPrice : null;
  const dataAsOf = live ? market.dataAsOf : null;

  const symbols = new Map<string, string>();
  for (const token of tokens) {
    if (token.address && token.symbol) symbols.set(token.address, token.symbol);
  }

  await discoverWallets(s, tokens, meter, now);
  const events = await collectEvents(s, meter, now);
  s.lastPollAt = now;

  const orchestrator = getEngine(s);
  const amountUSD = orchestrator.sizePosition().amountUSD;

  const investigations: Record<string, CopyInvestigation> = {};
  for (const trade of events) {
    if (trade.side !== "BUY" || investigations[trade.mint]) continue;
    let token = tokens.find((candidate) => candidate.address === trade.mint);
    if (!token) {
      try {
        const fetched = await fetchTokenByAddress(trade.mint);
        if (fetched) {
          token = fetched;
          if (fetched.symbol) symbols.set(trade.mint, fetched.symbol);
        }
      } catch {
        // No market data for this mint means the investigation cannot be built.
      }
    }
    if (!token) continue;
    investigations[trade.mint] = await investigateToken({
      trade,
      token,
      dataAsOf,
      now,
      solPriceUsd: solPrice,
      amountUSD,
      meter,
    });
  }

  const markets: Record<string, CopyMarket> = {};
  for (const token of tokens) {
    if (!token.address) continue;
    recordLiquidity(token.address, token.liquidity, now);
    markets[token.address] = {
      priceUSD: token.price,
      liquidityUSD: token.liquidity,
      liquidityChange5m: liquidityChange(token.address, now),
      sellabilityVerified: false,
    };
  }
  // Positions were verified when they were opened; mint/freeze authority cannot
  // come back once revoked, so that verification stays valid.
  for (const position of orchestrator.portfolio.getSummary().positions) {
    const market2 = markets[position.token];
    if (!market2) continue;
    market2.sellabilityVerified = position.meta?.["sellabilityVerified"] === true;
  }

  const traders = [...s.watchlist.values()].map((entry) => ({
    address: entry.address,
    label: entry.label,
    closedTrades: s.book(entry.address).closed,
  }));

  const washByWallet: Record<string, ReturnType<WashTradingDetector["evaluate"]>> = {};
  for (const entry of s.watchlist.values()) {
    const book = s.book(entry.address);
    washByWallet[entry.address] = washDetector.evaluate({
      address: entry.address,
      trades: book.recent.map((trade) => ({
        mint: trade.mint,
        side: trade.side,
        // SOL per token: the detector only compares ratios, so the unit is
        // irrelevant and no USD feed is needed.
        priceUsd: trade.priceSolPerToken,
        usdValue: solPrice && solPrice > 0 ? trade.solAmount * solPrice : null,
        blockTime: trade.blockTime,
      })),
    });
  }

  const result = orchestrator.runCycle({
    now,
    traders,
    events,
    investigations,
    markets,
    washByWallet,
  });

  // Persist paper activity so a restart can rebuild the portfolio and ledger.
  for (const decision of [...result.decisions, ...result.autoClosed]) {
    if (decision.opened && decision.mint) {
      const position = result.portfolio.positions.find((row) => row.token === decision.mint);
      if (position) {
        s.recordPaperOpen(decision.mint, position.amountUSD, position.entryPrice, position.meta);
      }
    }
    if (decision.closed) {
      const mint = decision.mint ?? decision.tokenAddress ?? null;
      const exitPrice = decision.exitPriceUSD ?? null;
      if (mint && typeof exitPrice === "number" && exitPrice > 0) {
        s.recordPaperClose(mint, exitPrice);
      }
      if (decision.ledgerRecord) {
        s.persistLedger(decision.ledgerRecord as Parameters<typeof s.persistLedger>[0]);
      }
    }
  }

  for (const decision of result.decisions) {
    if (!decision.mint) continue;
    if (!["BUY", "SKIP", "CLOSE", "EMERGENCY_CLOSE"].includes(decision.action)) continue;
    s.recordOpportunity(opportunityView(decision, s, now));
  }

  s.setCredits(meter.used);

  return {
    source: live ? "LIVE" : "DEMO",
    updatedAt: new Date(now).toISOString(),
    reason: live ? s.writeError : (market.reason ?? "Live market data unavailable."),
    mode: "PAPER_TRADING",
    liveTrading: false,
    paperStartingCapital: s.ledger.startingCapital,
    watchlist: [...s.watchlist.values()],
    maxWallets: CONFIG.smartMoney.maxWallets,
    traders: traderViews(result, s, washByWallet),
    trades: tradeViews(s, symbols, solPrice),
    opportunities: [...s.opportunities].reverse().slice(0, MAX_OPPORTUNITIES_SHOWN),
    performance: { ...result.ledger, byTrader: result.byTrader },
    portfolio: {
      cash: result.portfolio.cash,
      openPositions: result.portfolio.openPositions,
      totalEquity: result.portfolio.totalEquity,
      realizedPnL: result.portfolio.realizedPnL,
      unrealizedPnL: result.portfolio.unrealizedPnL,
      positions: result.portfolio.positions.map((position) => ({
        token: position.token,
        amountUSD: position.amountUSD,
        entryPrice: position.entryPrice,
        currentPrice: position.currentPrice,
        sourceWallet:
          typeof position.meta?.["sourceWallet"] === "string"
            ? position.meta["sourceWallet"]
            : null,
        openedAt: position.openedAt,
      })),
    },
    credits: creditView(s),
    provider: { name: "Helius", configured: true },
    nextPollAt: new Date(now + CONFIG.smartMoney.pollIntervalMs).toISOString(),
  };
}

// ---- public API ------------------------------------------------------------

export async function loadSmartMoney(): Promise<SmartMoneySnapshot> {
  const s = getStore();

  if (!heliusConfigured()) {
    return emptySnapshot(
      s,
      "HELIUS_API_KEY is not configured. Wallet discovery, trade history and paper copying stay off until a free Helius key is added.",
    );
  }

  const now = Date.now();
  if (lastSnapshot && now - lastCycleAt < CONFIG.smartMoney.pollIntervalMs) {
    return lastSnapshot;
  }

  try {
    const snapshot = await runCycle(s, now);
    lastSnapshot = snapshot;
    lastCycleAt = now;
    return snapshot;
  } catch (error) {
    if (lastSnapshot) {
      return { ...lastSnapshot, reason: `Refresh failed: ${describe(error)}` };
    }
    return emptySnapshot(s, `Smart-money cycle failed: ${describe(error)}`);
  }
}

export async function addWallet(
  address: string,
  label: string | null,
): Promise<SmartMoneySnapshot> {
  const s = getStore();
  s.addWatch(address, label, "MANUAL");
  lastSnapshot = null;
  return loadSmartMoney();
}

export async function removeWallet(address: string): Promise<SmartMoneySnapshot> {
  const s = getStore();
  s.removeWatch(address);
  pendingSignatures.delete(address);
  lastSnapshot = null;
  return loadSmartMoney();
}
