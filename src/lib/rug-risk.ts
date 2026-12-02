import { fmtPct, fmtUsd, type Token } from "./mock-data";

export type RiskRating = "GREEN" | "YELLOW" | "RED";
export type RiskObservation = {
  devSells2h: number; devHoldingPct: number; mintActive: boolean; freezeActive: boolean;
  top10Pct: number; unusualTx15m: number; blockedSells: boolean; liquidityChange15m: number; liquidityLocked: boolean;
};
export type RiskCheck = { name: string; rating: RiskRating; explanation: string };

// Invented observations, not on-chain analysis. Each token has an explicit sample snapshot.
export const riskSamples: Record<string, RiskObservation> = {
  BONK: { devSells2h: 0, devHoldingPct: 1.2, mintActive: false, freezeActive: false, top10Pct: 18, unusualTx15m: 0, blockedSells: false, liquidityChange15m: 1.8, liquidityLocked: true },
  WIF: { devSells2h: 0, devHoldingPct: 2.1, mintActive: false, freezeActive: false, top10Pct: 22, unusualTx15m: 0, blockedSells: false, liquidityChange15m: -1.2, liquidityLocked: true },
  POPCAT: { devSells2h: 1, devHoldingPct: 4, mintActive: false, freezeActive: false, top10Pct: 32, unusualTx15m: 2, blockedSells: false, liquidityChange15m: -4, liquidityLocked: true },
  MOODENG: { devSells2h: 1, devHoldingPct: 8, mintActive: false, freezeActive: false, top10Pct: 39, unusualTx15m: 3, blockedSells: false, liquidityChange15m: -12, liquidityLocked: true },
  GIGA: { devSells2h: 0, devHoldingPct: 7, mintActive: false, freezeActive: false, top10Pct: 41, unusualTx15m: 1, blockedSells: false, liquidityChange15m: -8, liquidityLocked: true },
  PNUT: { devSells2h: 1, devHoldingPct: 5, mintActive: false, freezeActive: false, top10Pct: 34, unusualTx15m: 2, blockedSells: false, liquidityChange15m: 4, liquidityLocked: true },
  SOLAMA: { devSells2h: 1, devHoldingPct: 9, mintActive: false, freezeActive: false, top10Pct: 36, unusualTx15m: 3, blockedSells: false, liquidityChange15m: -14, liquidityLocked: true },
  RUGZ: { devSells2h: 3, devHoldingPct: 18, mintActive: true, freezeActive: false, top10Pct: 82, unusualTx15m: 14, blockedSells: false, liquidityChange15m: -62, liquidityLocked: false },
  FROGE: { devSells2h: 2, devHoldingPct: 12, mintActive: false, freezeActive: true, top10Pct: 58, unusualTx15m: 11, blockedSells: true, liquidityChange15m: -38, liquidityLocked: true },
  MOONDOG: { devSells2h: 2, devHoldingPct: 16, mintActive: true, freezeActive: false, top10Pct: 67, unusualTx15m: 9, blockedSells: false, liquidityChange15m: -29, liquidityLocked: true },
  CHILLCAT: { devSells2h: 1, devHoldingPct: 21, mintActive: false, freezeActive: false, top10Pct: 49, unusualTx15m: 4, blockedSells: false, liquidityChange15m: -22, liquidityLocked: false },
};

export function assessRugRisk(
  token: Token,
  observation: RiskObservation | undefined = token.source === "LIVE" ? undefined : riskSamples[token.symbol],
) {
  if (!observation) {
    return {
      rating: "YELLOW" as RiskRating,
      unverified: true,
      checks: [] as RiskCheck[],
      summary:
        token.source === "LIVE"
          ? "Live market data only — holder, developer-wallet and liquidity-lock observations are not available, so this token stays UNVERIFIED."
          : "Risk observations unavailable. Safety cannot be assessed.",
    };
  }
  const o = observation;
  const checks: RiskCheck[] = [
    { name: "Developer wallet", rating: o.devSells2h >= 3 || o.devHoldingPct >= 20 ? "RED" : o.devSells2h > 0 || o.devHoldingPct >= 10 ? "YELLOW" : "GREEN", explanation: `${o.devSells2h} developer sells in 2h; developer holds ${o.devHoldingPct}% of supply. ${o.devSells2h >= 3 || o.devHoldingPct >= 20 ? "Repeated exits or concentrated developer ownership increase dump risk." : o.devSells2h > 0 ? "Developer selling warrants attention." : "No developer sells observed in this sample."}` },
    { name: "Ownership permissions", rating: o.mintActive || o.freezeActive ? "RED" : "GREEN", explanation: o.mintActive || o.freezeActive ? `${o.mintActive ? "Mint authority active: additional supply can be created. " : ""}${o.freezeActive ? "Freeze authority active: token accounts can be frozen." : ""}` : "Mint and freeze authorities revoked in this sample." },
    { name: "Holder concentration", rating: o.top10Pct >= 50 ? "RED" : o.top10Pct >= 30 ? "YELLOW" : "GREEN", explanation: `Top 10 wallets hold ${o.top10Pct}% of supply. ${o.top10Pct >= 50 ? "A small group controls most supply and could sell together." : o.top10Pct >= 30 ? "Elevated concentration creates coordinated sell-off risk." : "No elevated top-holder concentration in this sample."}` },
    { name: "Unusual transactions", rating: o.blockedSells || o.unusualTx15m >= 8 ? "RED" : o.unusualTx15m > 0 ? "YELLOW" : "GREEN", explanation: `${o.unusualTx15m} unusual transfers in 15m. ${o.blockedSells ? "Simulated sell attempts blocked: possible honeypot pattern." : o.unusualTx15m >= 8 ? "Clustered transfers may indicate coordinated exits or wash activity." : o.unusualTx15m > 0 ? "Unexpected transfer patterns need review." : "No unusual transfer patterns in this sample."}` },
    { name: "Liquidity changes", rating: o.liquidityChange15m <= -25 || !o.liquidityLocked ? "RED" : o.liquidityChange15m <= -10 || o.liquidityChange15m >= 50 || token.liquidity < 250000 ? "YELLOW" : "GREEN", explanation: `${fmtPct(o.liquidityChange15m)} liquidity in 15m; ${fmtUsd(token.liquidity)} remaining; ${o.liquidityLocked ? "locked" : "not locked"}. ${!o.liquidityLocked ? "Liquidity could be removed by its controller." : o.liquidityChange15m <= -25 ? "Rapid withdrawal raises early rug-pull risk." : o.liquidityChange15m <= -10 ? "Liquidity is falling unusually quickly." : o.liquidityChange15m >= 50 ? "Sudden liquidity increase requires review." : token.liquidity < 250000 ? "Thin liquidity increases exit risk." : "No sudden liquidity change in this sample."}` },
  ];
  const rating: RiskRating = checks.some(c => c.rating === "RED") ? "RED" : checks.some(c => c.rating === "YELLOW") ? "YELLOW" : "GREEN";
  const summary = rating === "GREEN" ? "No elevated warning signals in this sample. Not a safety guarantee." : checks.filter(c => c.rating === rating).map(c => c.name).join(" · ");
  return { rating, unverified: false, checks, summary };
}