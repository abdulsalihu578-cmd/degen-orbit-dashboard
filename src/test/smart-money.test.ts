import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

import { CreditMeter, CreditBudgetError, estimateMonthlyCredits } from "@/lib/smart-money/credits";
import { investigateToken, estimateSlippagePercent } from "@/lib/smart-money/investigator";
import { parseWalletSwap, signerWallets } from "@/lib/smart-money/providers/helius";
import { SmartMoneyStore } from "@/lib/smart-money/store";
import { TradeTracker, emptyBook } from "@/lib/smart-money/tracker";
import type { TraderTrade } from "@/lib/smart-money/types";
import type { Token } from "@/lib/mock-data";

const WALLET = "walletA";
const MINT = "mintA";
const NOW = Date.parse("2026-12-04T12:00:00.000Z");
const BLOCK_TIME = Math.floor(NOW / 1000) - 30;

const swapTx = (overrides: {
  pre?: number;
  post?: number;
  lamportsIn?: number;
  lamportsOut?: number;
  err?: unknown;
} = {}) => ({
  blockTime: BLOCK_TIME,
  slot: 500,
  meta: {
    err: overrides.err ?? null,
    fee: 5000,
    preBalances: [overrides.lamportsIn ?? 2_000_000_000, 0],
    postBalances: [overrides.lamportsOut ?? 1_500_000_000, 0],
    preTokenBalances: [
      { mint: MINT, owner: WALLET, uiTokenAmount: { uiAmountString: String(overrides.pre ?? 0) } }
    ],
    postTokenBalances: [
      { mint: MINT, owner: WALLET, uiTokenAmount: { uiAmountString: String(overrides.post ?? 1000) } }
    ]
  },
  transaction: {
    message: {
      accountKeys: [
        { pubkey: WALLET, signer: true },
        { pubkey: "Pool111111111111111111111111111111111111111", signer: false }
      ]
    }
  }
});

const trade = (overrides: Partial<TraderTrade> = {}): TraderTrade => ({
  wallet: WALLET,
  mint: MINT,
  side: "BUY",
  signature: "sig1",
  slot: 1,
  blockTime: 1_000,
  tokenAmount: 1000,
  solAmount: 1,
  priceSolPerToken: 0.001,
  feeLamports: 5000,
  fullExit: false,
  ...overrides
});

const liveToken: Token = {
  address: MINT,
  symbol: "AAA",
  name: "Alpha",
  price: 0.0006,
  change24h: 5,
  change5m: 2,
  change1h: 4,
  volume24h: 50000,
  liquidity: 50000,
  mcap: 500000,
  holders: null,
  ageHours: 2,
  aiScore: null,
  risk: "Unverified",
  signal: "Unverified",
  source: "LIVE"
};

describe("parseWalletSwap", () => {
  it("reads a SOL-quoted buy", () => {
    const parsed = parseWalletSwap(swapTx(), WALLET, { signature: "sig", slot: 500 });
    expect(parsed).not.toBeNull();
    expect(parsed?.side).toBe("BUY");
    expect(parsed?.solAmount).toBeCloseTo(0.5);
    expect(parsed?.tokenAmount).toBe(1000);
    expect(parsed?.priceSolPerToken).toBeCloseTo(0.0005);
    expect(parsed?.fullExit).toBe(false);
  });

  it("reads a full sell", () => {
    const parsed = parseWalletSwap(
      swapTx({ pre: 1000, post: 0, lamportsIn: 1_500_000_000, lamportsOut: 2_100_000_000 }),
      WALLET,
      { signature: "sig", slot: 500 }
    );
    expect(parsed?.side).toBe("SELL");
    expect(parsed?.solAmount).toBeCloseTo(0.6);
    expect(parsed?.fullExit).toBe(true);
  });

  it("ignores a failed transaction", () => {
    expect(parseWalletSwap(swapTx({ err: { InstructionError: [0, "Custom"] } }), WALLET, {
      signature: "sig",
      slot: 1
    })).toBeNull();
  });

  it("ignores a plain token transfer with no SOL leg", () => {
    expect(
      parseWalletSwap(swapTx({ lamportsIn: 2_000_000_000, lamportsOut: 2_000_000_000 }), WALLET, {
        signature: "sig",
        slot: 1
      })
    ).toBeNull();
  });

  it("ignores a token-for-token swap (fee-only SOL leg)", () => {
    expect(
      parseWalletSwap(swapTx({ lamportsIn: 2_000_000_000, lamportsOut: 1_999_995_000 }), WALLET, {
        signature: "sig",
        slot: 1
      })
    ).toBeNull();
  });

  it("ignores a transaction the wallet did not sign", () => {
    expect(parseWalletSwap(swapTx(), "someoneElse", { signature: "sig", slot: 1 })).toBeNull();
  });

  it("lists signers for discovery", () => {
    expect(signerWallets(swapTx())).toEqual([WALLET]);
  });
});

describe("TradeTracker", () => {
  it("turns a buy and a sell into a closed trade with realised P&L", () => {
    const book = emptyBook(WALLET);
    const tracker = new TradeTracker();

    tracker.apply(book, trade({ tokenAmount: 1000, solAmount: 1, priceSolPerToken: 0.001 }));
    const result = tracker.apply(
      book,
      trade({
        side: "SELL",
        signature: "sig2",
        blockTime: 1_600,
        tokenAmount: 1000,
        solAmount: 2,
        priceSolPerToken: 0.002,
        fullExit: true
      })
    );

    expect(result.closed).not.toBeNull();
    expect(result.closed?.pnlSol).toBeCloseTo(1);
    expect(result.closed?.returnPercent).toBeCloseTo(100);
    expect(result.closed?.holdMs).toBe(600_000);
    expect(book.closed).toHaveLength(1);
    expect(book.positions[MINT]).toBeUndefined();
  });

  it("counts a sell with no observed buy instead of inventing a basis", () => {
    const book = emptyBook(WALLET);
    const result = new TradeTracker().apply(book, trade({ side: "SELL" }));

    expect(result.status).toBe("UNMATCHED_SELL");
    expect(book.unmatchedSells).toBe(1);
    expect(book.closed).toHaveLength(0);
  });

  it("ignores dust trades", () => {
    const book = emptyBook(WALLET);
    const result = new TradeTracker().apply(book, trade({ solAmount: 0.0001 }));
    expect(result.status).toBe("DUST");
    expect(book.recent).toHaveLength(0);
  });

  it("averages multiple buys before a partial sell", () => {
    const book = emptyBook(WALLET);
    const tracker = new TradeTracker();
    tracker.apply(book, trade({ tokenAmount: 1000, solAmount: 1 }));
    tracker.apply(book, trade({ signature: "sig2", tokenAmount: 1000, solAmount: 3 }));

    const result = tracker.apply(
      book,
      trade({
        side: "SELL",
        signature: "sig3",
        tokenAmount: 1000,
        solAmount: 4,
        priceSolPerToken: 0.004
      })
    );

    // 4 SOL basis for 2000 tokens; selling half costs 2 SOL and yields 4 SOL.
    expect(result.closed?.pnlSol).toBeCloseTo(2);
    expect(book.positions[MINT]?.qty).toBeCloseTo(1000);
  });
});

describe("SmartMoneyStore", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "deejrah-sm-"));
  });

  it("dedupes a replayed trade by signature", () => {
    const store = new SmartMoneyStore({ filePath: path.join(dir, "events.jsonl") });
    const buy = trade();

    expect(store.recordTrade(buy).status).toBe("APPLIED");
    expect(store.recordTrade(buy).status).toBe("DUPLICATE");
    expect(store.book(WALLET).recent).toHaveLength(1);
  });

  it("persists and replays watchlist, trades and ledger rows", () => {
    const file = path.join(dir, "events.jsonl");
    const first = new SmartMoneyStore({ filePath: file });
    first.addWatch(WALLET, "Trader One", "MANUAL");
    first.recordTrade(trade());
    first.recordTrade(
      trade({
        side: "SELL",
        signature: "sig2",
        blockTime: 1_600,
        tokenAmount: 1000,
        solAmount: 1.5,
        priceSolPerToken: 0.0015
      })
    );

    const second = new SmartMoneyStore({ filePath: file });
    expect(second.watchlist.get(WALLET)?.label).toBe("Trader One");
    expect(second.book(WALLET).closed).toHaveLength(1);
    expect(second.hasSignature("sig2")).toBe(true);
    expect(second.recordTrade(trade()).status).toBe("DUPLICATE");
  });

  it("replays paper events in order so the portfolio can be rebuilt", () => {
    const file = path.join(dir, "events.jsonl");
    const store = new SmartMoneyStore({ filePath: file });
    store.recordPaperOpen(MINT, 10, 1, { sourceWallet: WALLET });
    store.recordPaperClose(MINT, 1.2);

    const replay = new SmartMoneyStore({ filePath: file });
    expect(replay.portfolioEvents.map((event) => event.t)).toEqual(["paper-open", "paper-close"]);
  });

  it("caps the watchlist", () => {
    const store = new SmartMoneyStore({ filePath: path.join(dir, "events.jsonl") });
    for (let i = 0; i < 5; i += 1) store.addWatch(`wallet${i}`);
    expect(() => store.addWatch("wallet5")).toThrow(/limited to 5/);
  });

  it("survives a torn last line", () => {
    const file = path.join(dir, "events.jsonl");
    const store = new SmartMoneyStore({ filePath: file });
    store.addWatch(WALLET, "ok", "MANUAL");
    fs.appendFileSync(file, '{"t":"trade","at":', "utf8");

    const replay = new SmartMoneyStore({ filePath: file });
    expect(replay.watchlist.size).toBe(1);
    expect(replay.writeError).toBeNull();
  });
});

describe("investigateToken", () => {
  const safetyLoader = async () => ({
    mintAuthorityRevoked: true,
    freezeAuthorityAbsent: true,
    top10HolderPercent: 20,
    holderCount: null,
    supply: "1000000"
  });

  it("builds an investigation from observations only", async () => {
    const result = await investigateToken({
      trade: trade({ blockTime: BLOCK_TIME, priceSolPerToken: 0.0000025 }),
      token: liveToken,
      dataAsOf: new Date(NOW - 5000).toISOString(),
      now: NOW,
      solPriceUsd: 200,
      amountUSD: 10,
      safetyLoader
    });

    expect(result.fresh).toBe(true);
    expect(result.safety.ok).toBe(true);
    expect(result.safety.unverified).toContain("holderCount");
    expect(result.entry.lagSeconds).toBeCloseTo(30);
    // 0.0006 / 200 = 3e-6 SOL vs 2.5e-6 → +20%.
    expect(result.entry.driftPercent).toBeCloseTo(20);
    expect(result.entry.roundTripCostPercent).toBeCloseTo(0.58, 1);
    expect(result.tick.priceChange5m).toBe(2);
  });

  it("marks a stale snapshot as not fresh", async () => {
    const result = await investigateToken({
      trade: trade({ blockTime: BLOCK_TIME }),
      token: liveToken,
      dataAsOf: new Date(NOW - 5 * 60_000).toISOString(),
      now: NOW,
      solPriceUsd: 200,
      amountUSD: 10,
      safetyLoader
    });

    expect(result.fresh).toBe(false);
    expect(result.freshReason).toMatch(/old/);
  });

  it("leaves drift unknown without a SOL price instead of guessing", async () => {
    const result = await investigateToken({
      trade: trade({ blockTime: BLOCK_TIME }),
      token: liveToken,
      dataAsOf: new Date(NOW - 1000).toISOString(),
      now: NOW,
      solPriceUsd: null,
      amountUSD: 10,
      safetyLoader
    });

    expect(result.entry.driftPercent).toBeNull();
  });

  it("blocks a token whose mint authority is not revoked", async () => {
    const result = await investigateToken({
      trade: trade({ blockTime: BLOCK_TIME }),
      token: liveToken,
      dataAsOf: new Date(NOW - 1000).toISOString(),
      now: NOW,
      solPriceUsd: 200,
      amountUSD: 10,
      safetyLoader: async () => ({
        mintAuthorityRevoked: false,
        freezeAuthorityAbsent: true,
        top10HolderPercent: 20,
        holderCount: null,
        supply: null
      })
    });

    expect(result.safety.ok).toBe(false);
    expect(result.safety.blockers.map((blocker) => blocker.code)).toContain(
      "MINT_AUTHORITY_UNVERIFIED"
    );
  });

  it("estimates slippage against pool depth", () => {
    expect(estimateSlippagePercent(10, 50000)).toBeCloseTo(0.04);
    expect(estimateSlippagePercent(10, 0)).toBeNull();
  });
});

describe("credit accounting", () => {
  it("projects monthly spend from the polling interval", () => {
    const estimate = estimateMonthlyCredits({ wallets: 5, pollIntervalMs: 60_000 });

    expect(estimate.breakdown).toHaveLength(4);
    expect(estimate.total).toBe(220_950);
    // Well inside the 500k sandbox budget and the 1M Helius Free plan.
    expect(estimate.total).toBeLessThan(500_000);
  });

  it("refuses to exceed the monthly budget", () => {
    const meter = new CreditMeter(100);
    meter.spend(60);
    expect(meter.snapshot().remaining).toBe(40);
    expect(() => meter.spend(50)).toThrow(CreditBudgetError);
  });
});
