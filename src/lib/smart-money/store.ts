// Phase 3 durable state: an append-only JSONL event log replayed on boot.
// Watchlist, observed trades, closed-trade history, paper positions, ledger
// rows, opportunities and credit usage survive a dev-server restart without a
// database.

import fs from "node:fs";
import path from "node:path";

import CONFIG from "../../../engine/config.js";
import { PaperLedger, type LedgerRecord } from "../../../engine/paper-ledger.js";
import { readServerEnv } from "../market-data/http";
import { CreditMeter } from "./credits";
import { emptyBook, TradeTracker, type ApplyResult } from "./tracker";
import type { OpportunityView, TraderTrade, WalletBook, WatchEntry } from "./types";

const MAX_OPPORTUNITIES = 200;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

type PortfolioEvent =
  | {
      t: "paper-open";
      at: number;
      mint: string;
      amountUSD: number;
      entryPrice: number;
      meta: Record<string, unknown> | null;
    }
  | { t: "paper-close"; at: number; mint: string; exitPrice: number };

type StoredEvent =
  | {
      t: "watch";
      at: number;
      address: string;
      label: string | null;
      source: "MANUAL" | "DISCOVERED";
      action: "ADD" | "REMOVE";
    }
  | { t: "trade"; at: number; trade: TraderTrade }
  | { t: "sig"; at: number; wallet: string; signature: string }
  | PortfolioEvent
  | { t: "ledger"; at: number; record: LedgerRecord }
  | { t: "opportunity"; at: number; opportunity: OpportunityView }
  | { t: "credits"; at: number; used: number };

function tradeKey(trade: TraderTrade): string {
  return `${trade.signature}:${trade.wallet}:${trade.mint}:${trade.side}`;
}

function defaultDir(): string {
  return readServerEnv("SMART_MONEY_DATA_DIR") || "/tmp/deejrah-smart-money";
}

export class SmartMoneyStore {
  readonly filePath: string;
  readonly watchlist = new Map<string, WatchEntry>();
  readonly books = new Map<string, WalletBook>();
  readonly seen = new Set<string>();
  readonly seenSignatures = new Set<string>();
  readonly opportunities: OpportunityView[] = [];
  readonly portfolioEvents: PortfolioEvent[] = [];
  readonly credits: CreditMeter;
  readonly ledger: PaperLedger;
  readonly tracker = new TradeTracker();
  lastPollAt = 0;
  lastDiscoveryAt = 0;
  writeError: string | null = null;

  constructor(options: { filePath?: string; startingCapital?: number; budget?: number } = {}) {
    const dir = defaultDir();
    this.filePath = options.filePath ?? path.join(dir, "events.jsonl");
    this.ledger = new PaperLedger(options.startingCapital ?? 1000);
    this.credits = new CreditMeter(options.budget ?? CONFIG.credits.monthlyBudget);
    this.replay();
  }

  // ---- watchlist -----------------------------------------------------------

  addWatch(
    address: string,
    label: string | null = null,
    source: "MANUAL" | "DISCOVERED" = "MANUAL",
  ): WatchEntry {
    const existing = this.watchlist.get(address);
    if (existing) return existing;
    if (this.watchlist.size >= CONFIG.smartMoney.maxWallets) {
      throw new Error(`Watchlist is limited to ${CONFIG.smartMoney.maxWallets} wallets.`);
    }
    const entry: WatchEntry = { address, label, source, addedAt: Date.now() };
    this.record({ t: "watch", at: entry.addedAt, address, label, source, action: "ADD" });
    return entry;
  }

  removeWatch(address: string): boolean {
    if (!this.watchlist.has(address)) return false;
    this.record({
      t: "watch",
      at: Date.now(),
      address,
      label: null,
      source: "MANUAL",
      action: "REMOVE",
    });
    return true;
  }

  isWatched(address: string): boolean {
    return this.watchlist.has(address);
  }

  // ---- trades --------------------------------------------------------------

  book(wallet: string): WalletBook {
    let book = this.books.get(wallet);
    if (!book) {
      book = emptyBook(wallet);
      this.books.set(wallet, book);
    }
    return book;
  }

  // Signature-level dedupe: a re-poll never pays to parse the same transaction
  // twice, and a transaction that yields no trade is remembered too.
  hasSignature(signature: string): boolean {
    return this.seenSignatures.has(signature);
  }

  recordSignature(wallet: string, signature: string): boolean {
    if (this.seenSignatures.has(signature)) return false;
    this.seenSignatures.add(signature);
    this.persist({ t: "sig", at: Date.now(), wallet, signature });
    return true;
  }

  recordTrade(trade: TraderTrade): ApplyResult | { status: "DUPLICATE"; closed: null } {
    const key = tradeKey(trade);
    if (this.seen.has(key)) return { status: "DUPLICATE", closed: null };
    this.seen.add(key);
    const result = this.tracker.apply(this.book(trade.wallet), trade);
    this.persist({ t: "trade", at: trade.blockTime * 1000, trade });
    return result;
  }

  markPolled(wallet: string, at: number, error: string | null = null) {
    const book = this.book(wallet);
    book.lastPolledAt = at;
    book.degraded = error !== null;
    book.lastError = error;
  }

  // ---- paper trading -------------------------------------------------------

  recordPaperOpen(
    mint: string,
    amountUSD: number,
    entryPrice: number,
    meta: Record<string, unknown> | null,
  ) {
    this.record({ t: "paper-open", at: Date.now(), mint, amountUSD, entryPrice, meta });
  }

  recordPaperClose(mint: string, exitPrice: number) {
    this.record({ t: "paper-close", at: Date.now(), mint, exitPrice });
  }

  // The orchestrator already wrote the row into the shared ledger; this only
  // makes it durable so a restart can replay it.
  persistLedger(record: LedgerRecord) {
    this.persist({ t: "ledger", at: record.closedAt, record });
  }

  recordOpportunity(opportunity: OpportunityView) {
    this.record({ t: "opportunity", at: opportunity.at, opportunity });
  }

  setCredits(used: number) {
    this.record({ t: "credits", at: Date.now(), used });
  }

  // ---- internals -----------------------------------------------------------

  private record(event: StoredEvent) {
    this.applyEvent(event);
    this.persist(event);
  }

  private applyEvent(event: StoredEvent) {
    switch (event.t) {
      case "watch": {
        if (event.action === "ADD") {
          this.watchlist.set(event.address, {
            address: event.address,
            label: event.label,
            source: event.source,
            addedAt: event.at,
          });
        } else {
          this.watchlist.delete(event.address);
        }
        break;
      }
      case "trade": {
        const key = tradeKey(event.trade);
        if (this.seen.has(key)) break;
        this.seen.add(key);
        this.seenSignatures.add(event.trade.signature);
        this.tracker.apply(this.book(event.trade.wallet), event.trade);
        break;
      }
      case "sig":
        this.seenSignatures.add(event.signature);
        break;
      case "paper-open":
      case "paper-close":
        this.portfolioEvents.push(event);
        break;
      case "ledger":
        this.ledger.record(event.record);
        break;
      case "opportunity": {
        this.opportunities.push(event.opportunity);
        if (this.opportunities.length > MAX_OPPORTUNITIES) {
          this.opportunities.splice(0, this.opportunities.length - MAX_OPPORTUNITIES);
        }
        break;
      }
      case "credits":
        this.credits.restore(event.used);
        break;
    }
  }

  private persist(event: StoredEvent) {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      if (fs.existsSync(this.filePath) && fs.statSync(this.filePath).size > MAX_FILE_BYTES) {
        fs.renameSync(this.filePath, `${this.filePath}.1`);
      }
      fs.appendFileSync(this.filePath, `${JSON.stringify(event)}\n`, "utf8");
      this.writeError = null;
    } catch (error) {
      // Persistence must never take the dashboard down; the failure is surfaced
      // in the snapshot instead.
      this.writeError =
        error instanceof Error ? error.message : "Could not persist smart-money state.";
    }
  }

  private replay() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const text = fs.readFileSync(this.filePath, "utf8");
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        try {
          this.applyEvent(JSON.parse(line) as StoredEvent);
        } catch {
          // Skip a torn line (an interrupted write) and keep replaying.
        }
      }
    } catch (error) {
      this.writeError =
        error instanceof Error ? error.message : "Could not read smart-money state.";
    }
  }
}
