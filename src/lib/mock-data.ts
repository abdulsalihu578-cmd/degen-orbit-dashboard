// Simulated data only — no real wallets, prices, or trades.
// Live tokens reuse this shape; fields the live source cannot provide stay null.
export type DataSource = "LIVE" | "DEMO";

export type Token = {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  // Short-window changes are only present when the live source reports them.
  change5m?: number | null;
  change1h?: number | null;
  volume24h: number;
  liquidity: number;
  mcap: number;
  holders: number | null; // null = live source has no holder data (UNVERIFIED)
  ageHours: number | null;
  aiScore: number | null; // 0-100, null = no AI score for live tokens
  risk: "Low" | "Medium" | "High" | "Unverified";
  signal: "Buy" | "Watch" | "Avoid" | "Unverified";
  suspicious?: boolean;
  warnings?: string[];
  source?: DataSource; // undefined/"DEMO" = sample data
  address?: string;
  dex?: string;
  pairUrl?: string;
};

export const tokens: Token[] = [
  { symbol: "BONK", name: "Bonk", price: 0.0000284, change24h: 12.4, volume24h: 182_000_000, liquidity: 41_000_000, mcap: 1_920_000_000, holders: 812_400, ageHours: 16_000, aiScore: 82, risk: "Low", signal: "Buy" },
  { symbol: "WIF", name: "dogwifhat", price: 2.41, change24h: -4.2, volume24h: 310_000_000, liquidity: 58_000_000, mcap: 2_400_000_000, holders: 201_300, ageHours: 12_000, aiScore: 74, risk: "Low", signal: "Watch" },
  { symbol: "POPCAT", name: "Popcat", price: 0.83, change24h: 22.9, volume24h: 96_000_000, liquidity: 18_500_000, mcap: 812_000_000, holders: 98_200, ageHours: 9_800, aiScore: 79, risk: "Medium", signal: "Buy" },
  { symbol: "MOODENG", name: "Moo Deng", price: 0.198, change24h: 48.1, volume24h: 64_000_000, liquidity: 6_200_000, mcap: 196_000_000, holders: 54_100, ageHours: 1_400, aiScore: 68, risk: "Medium", signal: "Watch" },
  { symbol: "GIGA", name: "Gigachad", price: 0.041, change24h: -11.7, volume24h: 12_400_000, liquidity: 3_100_000, mcap: 39_000_000, holders: 21_800, ageHours: 4_200, aiScore: 51, risk: "Medium", signal: "Watch" },
  { symbol: "PNUT", name: "Peanut", price: 0.612, change24h: 6.3, volume24h: 140_000_000, liquidity: 22_000_000, mcap: 610_000_000, holders: 120_900, ageHours: 900, aiScore: 71, risk: "Medium", signal: "Buy" },
  { symbol: "RUGZ", name: "Rugzilla", price: 0.000412, change24h: 312.5, volume24h: 2_100_000, liquidity: 48_000, mcap: 410_000, holders: 612, ageHours: 3, aiScore: 12, risk: "High", signal: "Avoid", suspicious: true, warnings: ["Mint authority not revoked", "Liquidity not locked", "Top 10 wallets hold 82% of supply", "Dev wallet sold 3 times in 2h"] },
  { symbol: "FROGE", name: "Froge Sol", price: 0.0031, change24h: 88.2, volume24h: 870_000, liquidity: 210_000, mcap: 3_100_000, holders: 2_410, ageHours: 11, aiScore: 44, risk: "High", signal: "Watch", suspicious: true, warnings: ["Freeze authority active", "Liquidity under $250K", "Honeypot pattern detected"] },
  { symbol: "MOONDOG", name: "Moon Dog", price: 0.00018, change24h: 154.0, volume24h: 1_400_000, liquidity: 96_000, mcap: 890_000, holders: 1_120, ageHours: 6, aiScore: 38, risk: "High", signal: "Avoid", suspicious: true, warnings: ["Mint authority not revoked", "Top 10 wallets hold 67% of supply"] },
  { symbol: "SOLAMA", name: "Solama Jr", price: 0.0072, change24h: 61.3, volume24h: 2_800_000, liquidity: 640_000, mcap: 7_200_000, holders: 8_940, ageHours: 19, aiScore: 57, risk: "Medium", signal: "Watch" },
  { symbol: "CHILLCAT", name: "Chill Cat", price: 0.0014, change24h: -8.9, volume24h: 310_000, liquidity: 88_000, mcap: 1_300_000, holders: 1_870, ageHours: 9, aiScore: 29, risk: "High", signal: "Avoid", suspicious: true, warnings: ["Liquidity not locked", "Dev wallet holds 21% of supply"] },
];

export const holdings = [
  { symbol: "SOL", amount: 42.8, value: 7_276, change24h: 3.1 },
  { symbol: "BONK", amount: 98_000_000, value: 2_783, change24h: 12.4 },
  { symbol: "WIF", amount: 820, value: 1_976, change24h: -4.2 },
  { symbol: "POPCAT", amount: 1_450, value: 1_203, change24h: 22.9 },
  { symbol: "PNUT", amount: 1_100, value: 673, change24h: 6.3 },
];

export const portfolioHistory = Array.from({ length: 30 }, (_, i) => ({
  day: `D${i + 1}`,
  value: Math.round(9800 + i * 160 + Math.sin(i / 2.3) * 900 + (i % 4) * 120),
}));

export const market = {
  solPrice: 170.0,
  solChange: 3.1,
  memeMcap: 14_800_000_000,
  memeMcapChange: 5.8,
  dexVolume: 2_940_000_000,
  newLaunches: 18_204,
  sentiment: 72, // 0-100 fear/greed
};

export const fmtUsd = (n: number) => {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  if (n < 0.01) return `$${n.toPrecision(3)}`;
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
};
export const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

export type TrackedWallet = {
  address: string;
  label: string;
  pnl30d: number;
  winRate: number;
  trades: number;
  activity: { side: "Buy" | "Sell"; token: string; amountUsd: number; minsAgo: number }[];
};

export const trackedWallets: TrackedWallet[] = [
  { address: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU", label: "Smart Whale", pnl30d: 184_200, winRate: 78, trades: 142, activity: [
    { side: "Buy", token: "POPCAT", amountUsd: 24_000, minsAgo: 4 }, { side: "Sell", token: "WIF", amountUsd: 51_300, minsAgo: 38 }, { side: "Buy", token: "PNUT", amountUsd: 12_800, minsAgo: 95 } ] },
  { address: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", label: "Early Sniper", pnl30d: 96_450, winRate: 71, trades: 388, activity: [
    { side: "Buy", token: "FROGE", amountUsd: 1_900, minsAgo: 2 }, { side: "Sell", token: "MOODENG", amountUsd: 8_400, minsAgo: 21 } ] },
  { address: "3Kf8vNqBaVt5p1YcRz6HhW2xJmE4LdTqSuG9oPnAbCdE", label: "Degen Dan", pnl30d: 41_020, winRate: 58, trades: 611, activity: [
    { side: "Sell", token: "BONK", amountUsd: 6_200, minsAgo: 12 }, { side: "Buy", token: "GIGA", amountUsd: 3_100, minsAgo: 60 } ] },
  { address: "5HpYk2Qm8RtVx4NcB7wLzA1sDfG3jK6uE9oPiT0yWqXr", label: "Swing Trader", pnl30d: 12_780, winRate: 63, trades: 74, activity: [
    { side: "Buy", token: "BONK", amountUsd: 4_500, minsAgo: 47 } ] },
  { address: "2BvTr9cXnM4kLp7QwE1sZaY6uH3gFdJ8oRiN5tVyCxKm", label: "Exit Liquidity", pnl30d: -22_340, winRate: 31, trades: 205, activity: [
    { side: "Buy", token: "RUGZ", amountUsd: 2_200, minsAgo: 8 }, { side: "Sell", token: "FROGE", amountUsd: 400, minsAgo: 33 } ] },
];

export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
