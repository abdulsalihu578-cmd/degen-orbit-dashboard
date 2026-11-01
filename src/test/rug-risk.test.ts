import { describe, expect, it } from "vitest";
import { assessRugRisk, riskSamples, type RiskObservation } from "@/lib/rug-risk";
import { tokens } from "@/lib/mock-data";

const token = tokens.find(t => t.symbol === "BONK");
if (!token) throw new Error("Missing BONK fixture");
const base: RiskObservation = { devSells2h: 0, devHoldingPct: 1, mintActive: false, freezeActive: false, top10Pct: 18, unusualTx15m: 0, blockedSells: false, liquidityChange15m: 0, liquidityLocked: true };
const evaluate = (patch: Partial<RiskObservation>) => assessRugRisk(token, { ...base, ...patch });

describe("Early rug-pull sample rules", () => {
  it("returns GREEN when all five observations have no elevated signals", () => {
    const result = evaluate({});
    expect(result.rating).toBe("GREEN");
    expect(result.checks).toHaveLength(5);
    expect(result.checks.every(c => c.rating === "GREEN")).toBe(true);
  });
  it("flags developer sales as YELLOW and three sales in 2h as RED", () => {
    expect(evaluate({ devSells2h: 1 }).rating).toBe("YELLOW");
    expect(evaluate({ devSells2h: 2 }).rating).toBe("YELLOW");
    expect(evaluate({ devSells2h: 3 }).rating).toBe("RED");
  });
  it("flags 20% developer ownership as RED", () => {
    expect(evaluate({ devHoldingPct: 19.9 }).rating).toBe("YELLOW");
    expect(evaluate({ devHoldingPct: 20 }).rating).toBe("RED");
  });
  it.each(["mintActive", "freezeActive"] as const)("flags active %s permission as RED", key => {
    expect(evaluate({ [key]: true }).rating).toBe("RED");
  });
  it("flags 30% top-holder concentration as YELLOW and 50% as RED", () => {
    expect(evaluate({ top10Pct: 29.9 }).rating).toBe("GREEN");
    expect(evaluate({ top10Pct: 30 }).rating).toBe("YELLOW");
    expect(evaluate({ top10Pct: 50 }).rating).toBe("RED");
  });
  it("flags unusual transactions and escalates eight transfers in 15m to RED", () => {
    expect(evaluate({ unusualTx15m: 1 }).rating).toBe("YELLOW");
    expect(evaluate({ unusualTx15m: 8 }).rating).toBe("RED");
  });
  it("flags blocked sell attempts as RED", () => expect(evaluate({ blockedSells: true }).rating).toBe("RED"));
  it("flags 10% liquidity loss as YELLOW and 25% loss in 15m as RED", () => {
    expect(evaluate({ liquidityChange15m: -9.9 }).rating).toBe("GREEN");
    expect(evaluate({ liquidityChange15m: -10 }).rating).toBe("YELLOW");
    expect(evaluate({ liquidityChange15m: -25 }).rating).toBe("RED");
  });
  it("flags unlocked liquidity as RED", () => expect(evaluate({ liquidityLocked: false }).rating).toBe("RED"));
  it("flags sudden 50% liquidity increases as YELLOW", () => expect(evaluate({ liquidityChange15m: 50 }).rating).toBe("YELLOW"));
  it("does not treat missing observations as GREEN", () => expect(assessRugRisk({ ...token, symbol: "UNKNOWN" }).rating).toBe("YELLOW"));
  it("covers every scanner token and keeps suspicious samples RED", () => {
    for (const sample of tokens) {
      expect(riskSamples[sample.symbol]).toBeDefined();
      if (sample.suspicious) expect(assessRugRisk(sample).rating).toBe("RED");
    }
  });
});