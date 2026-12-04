export type WashSignal = { code: string; weight: number; detail: string };

export type WashResult = {
  address: string | null;
  suspected: boolean;
  confidence: number;
  signals: WashSignal[];
  trades: number;
  roundTrips: number;
};

export class WashTradingDetector {
  constructor(options?: {
    roundTripMs?: number;
    priceTolerance?: number;
    minRoundTripUsd?: number;
    threshold?: number;
  });
  evaluate(observations?: {
    address?: string | null;
    trades?: {
      mint: string;
      side: "BUY" | "SELL";
      usdValue?: number | null;
      priceUsd?: number | null;
      blockTime: number;
    }[];
    cluster?: { wallets?: { address: string; funder?: string | null }[] };
    coTrades?: { mint: string; walletCount: number; windowMs: number }[];
  }): WashResult;
}
