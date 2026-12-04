// Phase 3 trade bookkeeping. Pure: it turns a wallet's observed swaps into a
// running position and a closed-trade history. Realised P&L is denominated in
// SOL, so it never depends on a USD price feed that could be missing.

import type { ClosedTrade, TraderTrade, WalletBook } from "./types";

export const MAX_CLOSED_PER_WALLET = 500;
const EPSILON = 1e-9;

export const MAX_RECENT_TRADES = 100;

export function emptyBook(wallet: string): WalletBook {
  return {
    wallet,
    positions: {},
    closed: [],
    recent: [],
    unmatchedSells: 0,
    lastPolledAt: null,
    degraded: false,
    lastError: null,
  };
}

export type ApplyResult = {
  status: "APPLIED" | "DUST" | "UNMATCHED_SELL";
  closed: ClosedTrade | null;
};

export class TradeTracker {
  minTradeSol: number;

  constructor(options: { minTradeSol?: number } = {}) {
    this.minTradeSol = Number.isFinite(options.minTradeSol)
      ? (options.minTradeSol as number)
      : 0.001;
  }

  apply(book: WalletBook, trade: TraderTrade): ApplyResult {
    if (!Number.isFinite(trade.solAmount) || trade.solAmount < this.minTradeSol) {
      return { status: "DUST", closed: null };
    }

    book.recent.push(trade);
    if (book.recent.length > MAX_RECENT_TRADES) {
      book.recent = book.recent.slice(-MAX_RECENT_TRADES);
    }

    if (trade.side === "BUY") {
      const position = book.positions[trade.mint] ?? {
        qty: 0,
        costSol: 0,
        firstBuyAt: trade.blockTime,
        lastBuyAt: trade.blockTime,
      };
      position.qty += trade.tokenAmount;
      position.costSol += trade.solAmount;
      position.lastBuyAt = trade.blockTime;
      book.positions[trade.mint] = position;
      return { status: "APPLIED", closed: null };
    }

    const position = book.positions[trade.mint];
    // A sell with no observed buy is not a trade we can score; count it and
    // move on rather than inventing a cost basis.
    if (!position || position.qty <= EPSILON) {
      book.unmatchedSells += 1;
      return { status: "UNMATCHED_SELL", closed: null };
    }

    const qtySold = Math.min(trade.tokenAmount, position.qty);
    const fraction = qtySold / position.qty;
    const costBasis = position.costSol * fraction;
    const proceeds = trade.priceSolPerToken * qtySold;
    const pnlSol = proceeds - costBasis;
    const returnPercent = costBasis > EPSILON ? (pnlSol / costBasis) * 100 : 0;

    const closed: ClosedTrade = {
      mint: trade.mint,
      pnlSol,
      returnPercent,
      closedAt: trade.blockTime,
      holdMs: Math.max(0, (trade.blockTime - position.firstBuyAt) * 1000),
    };

    position.qty -= qtySold;
    position.costSol -= costBasis;
    if (position.qty <= EPSILON) delete book.positions[trade.mint];

    book.closed.push(closed);
    if (book.closed.length > MAX_CLOSED_PER_WALLET) {
      book.closed = book.closed.slice(-MAX_CLOSED_PER_WALLET);
    }

    return { status: "APPLIED", closed };
  }
}
