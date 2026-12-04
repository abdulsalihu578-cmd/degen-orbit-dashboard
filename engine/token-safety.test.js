import { describe, expect, it } from "vitest";
import { assessTokenSafety } from "./token-safety.js";

const safe = {
  liquidityUSD: 50000,
  volume24hUSD: 20000,
  marketCapUSD: 500000,
  holderCount: 500,
  top10HolderPercent: 20,
  developerHoldingPercent: 2,
  liquidityLocked: true,
  mintAuthorityRevoked: true,
  freezeAuthorityAbsent: true,
};

describe("assessTokenSafety", () => {
  it("passes a token whose on-chain authorities are verified", () => {
    const result = assessTokenSafety(safe);

    expect(result.ok).toBe(true);
    expect(result.riskScore).toBe(0);
    expect(result.blockers).toEqual([]);
    expect(result.unverified).toEqual([]);
  });

  it("fails closed when mint authority cannot be verified", () => {
    const result = assessTokenSafety({ ...safe, mintAuthorityRevoked: null });

    expect(result.ok).toBe(false);
    expect(result.blockers.map((b) => b.code)).toContain("MINT_AUTHORITY_UNVERIFIED");
  });

  it("blocks an active mint or freeze authority", () => {
    const result = assessTokenSafety({
      ...safe,
      mintAuthorityRevoked: false,
      freezeAuthorityAbsent: false,
    });

    expect(result.blockers.map((b) => b.code)).toEqual([
      "MINT_AUTHORITY_UNVERIFIED",
      "FREEZE_AUTHORITY_UNVERIFIED",
    ]);
  });

  it("blocks insufficient liquidity", () => {
    expect(assessTokenSafety({ ...safe, liquidityUSD: 900 }).blockers.map((b) => b.code)).toContain(
      "INSUFFICIENT_LIQUIDITY",
    );
    expect(assessTokenSafety({ ...safe, liquidityUSD: null }).ok).toBe(false);
  });

  it("blocks holder concentration when it is verified", () => {
    const result = assessTokenSafety({ ...safe, top10HolderPercent: 82 });
    expect(result.blockers.map((b) => b.code)).toContain("HOLDER_CONCENTRATION");
  });

  it("marks holder data unverified instead of inventing it", () => {
    const result = assessTokenSafety({
      ...safe,
      top10HolderPercent: null,
      holderCount: null,
      developerHoldingPercent: null,
      liquidityLocked: null,
    });

    expect(result.ok).toBe(true);
    expect(result.unverified).toEqual([
      "top10HolderPercent",
      "holderCount",
      "developerHoldingPercent",
      "liquidityLocked",
    ]);
    expect(result.riskScore).toBe(20);
  });

  it("warns on suspicious volume and unlocked liquidity", () => {
    const result = assessTokenSafety({
      ...safe,
      volume24hUSD: 5000000,
      liquidityLocked: false,
    });

    expect(result.warnings).toHaveLength(2);
    expect(result.ok).toBe(true);
  });
});
