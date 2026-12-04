import { describe, expect, it } from "vitest";
import { evaluateBuy, evaluateSell } from "./copy-decision.js";

const trader = { status: "EVALUATED", score: 72, grade: "B", confidence: 0.8 };
const wash = { suspected: false, confidence: 0 };
const signal = { signal: "PAPER_BUY_CANDIDATE", reason: "Initial entry conditions satisfied." };
const risk = { approved: true, reasons: [] };
const position = { hasOpen: false, cooldownActive: false };

const investigation = (overrides = {}) => ({
  mint: "mint1",
  symbol: "TEST",
  fresh: true,
  freshReason: null,
  ageMs: 2000,
  safety: { ok: true, riskScore: 10, blockers: [], unverified: [], warnings: [] },
  entry: {
    lagSeconds: 12,
    driftPercent: 3,
    slippageEstimatePercent: 1,
    roundTripCostPercent: 3,
    traderPriceSolPerToken: 0.001,
  },
  tick: {},
  ...overrides,
});

const evaluate = (overrides = {}) =>
  evaluateBuy({
    trader,
    wash,
    investigation: investigation(),
    signal,
    risk,
    position,
    ...overrides,
  });

describe("evaluateBuy", () => {
  it("buys only when every gate passes", () => {
    const result = evaluate();
    expect(result.action).toBe("BUY");
    expect(result.reasons).toEqual([]);
    expect(result.gates).toHaveLength(9);
  });

  it("skips a trader with insufficient verified history", () => {
    const result = evaluate({
      trader: { status: "INSUFFICIENT_DATA", score: null, confidence: 0 },
    });
    expect(result.action).toBe("SKIP");
    expect(result.reasons).toEqual(["TRADER_RANKED"]);
  });

  it("skips a low-confidence or low-score trader", () => {
    expect(evaluate({ trader: { ...trader, score: 40 } }).reasons).toContain("TRADER_RANKED");
    expect(evaluate({ trader: { ...trader, confidence: 0.3 } }).reasons).toContain("TRADER_RANKED");
  });

  it("skips a wallet suspected of wash trading", () => {
    const result = evaluate({ wash: { suspected: true, confidence: 0.6 } });
    expect(result.reasons).toContain("TRADER_NOT_SUSPECTED");
  });

  it("rejects stale data", () => {
    const result = evaluate({
      investigation: investigation({ fresh: false, freshReason: "60s old" }),
    });
    expect(result.reasons).toEqual(["DATA_FRESH"]);
  });

  it("rejects a token that fails safety", () => {
    const result = evaluate({
      investigation: investigation({
        safety: {
          ok: false,
          riskScore: 80,
          blockers: [{ code: "MINT_AUTHORITY_UNVERIFIED", detail: "unknown" }],
          unverified: [],
          warnings: [],
        },
      }),
    });
    expect(result.reasons).toContain("TOKEN_SAFETY");
    expect(result.gates.find((g) => g.code === "TOKEN_SAFETY")?.detail).toContain(
      "MINT_AUTHORITY_UNVERIFIED",
    );
  });

  it("rejects an entry that is already too late", () => {
    const late = evaluate({
      investigation: investigation({ entry: { ...investigation().entry, lagSeconds: 600 } }),
    });
    expect(late.reasons).toContain("NOT_TOO_LATE");

    const drifted = evaluate({
      investigation: investigation({ entry: { ...investigation().entry, driftPercent: 80 } }),
    });
    expect(drifted.reasons).toContain("NOT_TOO_LATE");

    const unknown = evaluate({
      investigation: investigation({ entry: { ...investigation().entry, driftPercent: null } }),
    });
    expect(unknown.reasons).toContain("NOT_TOO_LATE");
  });

  it("requires DEEJARH's own signal", () => {
    const result = evaluate({
      signal: { signal: "WAIT", reason: "Entry conditions not satisfied." },
    });
    expect(result.reasons).toContain("OWN_SIGNAL");
  });

  it("requires risk approval", () => {
    const result = evaluate({
      risk: { approved: false, reasons: ["Trade exceeds maximum trade size."] },
    });
    expect(result.reasons).toContain("RISK_APPROVED");
  });

  it("prevents duplicate positions and post-exit re-entry", () => {
    expect(evaluate({ position: { hasOpen: true, cooldownActive: false } }).reasons).toContain(
      "NO_DUPLICATE",
    );
    expect(evaluate({ position: { hasOpen: false, cooldownActive: true } }).reasons).toContain(
      "NO_DUPLICATE",
    );
  });

  it("rejects an entry whose estimated cost is too high", () => {
    const result = evaluate({
      investigation: investigation({
        entry: { ...investigation().entry, roundTripCostPercent: 12 },
      }),
    });
    expect(result.reasons).toContain("COST_BUDGET");
  });

  it("collects every failing reason at once", () => {
    const result = evaluate({
      trader: { status: "INSUFFICIENT_DATA", score: null, confidence: 0 },
      investigation: investigation({ fresh: false }),
      signal: { signal: "BLOCK", reason: "no" },
      risk: { approved: false, reasons: ["no"] },
    });
    expect(result.reasons).toEqual(["TRADER_RANKED", "DATA_FRESH", "OWN_SIGNAL", "RISK_APPROVED"]);
  });
});

describe("evaluateSell", () => {
  const open = { token: "mint1", entryPrice: 1, currentPrice: 1.1, profitPercent: 10 };

  it("ignores a sell for a token we do not hold", () => {
    expect(evaluateSell({ position: null }).action).toBe("NONE");
  });

  it("closes on an exit rule", () => {
    const result = evaluateSell({
      position: open,
      exit: { action: "SELL_SIGNAL", reason: "Take-profit threshold reached." },
    });
    expect(result.action).toBe("CLOSE");
    expect(result.reason).toBe("Take-profit threshold reached.");
  });

  it("closes immediately when sellability cannot be verified", () => {
    const result = evaluateSell({
      position: open,
      exit: { action: "BLOCKED", reason: "Sellability is not verified." },
    });
    expect(result.action).toBe("EMERGENCY_CLOSE");
    expect(result.reason).toBe("SELLABILITY_UNVERIFIED");
  });

  it("closes on a liquidity event", () => {
    const result = evaluateSell({
      position: open,
      exit: { action: "SELL_REVIEW", reason: "Rapid liquidity decline." },
    });
    expect(result.action).toBe("EMERGENCY_CLOSE");
  });

  it("does not blindly follow a trader's sell into a loss", () => {
    const result = evaluateSell({
      position: { ...open, profitPercent: -4 },
      exit: { action: "HOLD", reason: "Exit thresholds not reached." },
      traderExit: { seen: true, fullExit: true, liquidityDropPercent: 0 },
    });
    expect(result.action).toBe("HOLD");
    expect(result.reason).toBe("TRADER_EXIT_IGNORED");
  });

  it("takes profit when the trader exits while we are up", () => {
    const result = evaluateSell({
      position: { ...open, profitPercent: 6 },
      exit: { action: "HOLD", reason: "Exit thresholds not reached." },
      traderExit: { seen: true, fullExit: true, liquidityDropPercent: 0 },
    });
    expect(result.action).toBe("CLOSE");
    expect(result.reason).toBe("TRADER_EXITED_IN_PROFIT");
  });

  it("exits a full trader dump when liquidity is draining", () => {
    const result = evaluateSell({
      position: { ...open, profitPercent: -2 },
      exit: { action: "HOLD", reason: "Exit thresholds not reached." },
      traderExit: { seen: true, fullExit: true, liquidityDropPercent: 14 },
    });
    expect(result.action).toBe("CLOSE");
    expect(result.reason).toBe("TRADER_FULL_EXIT_LIQUIDITY");
  });
});
