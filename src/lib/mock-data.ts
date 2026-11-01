// Simulated data only — no real wallets, prices, or trades.
export type Token = {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  volume24h: number;
  liquidity: number;
  mcap: number;
  holders: number;
  ageHours: number;
  aiScore: number; // 0-100
  risk: "Low" | "Medium" | "High";
  signal: "Buy" | "Watch" | "Avoid";
};

export const tokens: Token[] = [
  { symbol: "BONK", name: "Bonk", price: 0.0000284, change24h: 12.4, volume24h: 182_000_000, liquidity: 41_000_000, mcap: 1_920_000_000, holders: 812_400, ageHours: 16_000, aiScore: 82, risk: "Low", signal: "Buy" },
  { symbol: "WIF", name: "dogwifhat", price: 2.41, change24h: -4.2, volume24h: 310_000_000, liquidity: 58_000_000, mcap: 2_400_000_000, holders: 201_300, ageHours: 12_000, aiScore: 74, risk: "Low", signal: "Watch" },
  { symbol: "POPCAT", name: "Popcat", price: 0.83, change24h: 22.9, volume24h: 96_000_000, liquidity: 18_500_000, mcap: 812_000_000, holders: 98_200, ageHours: 9_800, aiScore: 79, risk: "Medium", signal: "Buy" },
  { symbol: "MOODENG", name: "Moo Deng", price: 0.198, change24h: 48.1, volume24h: 64_000_000, liquidity: 6_200_000, mcap: 196_000_000, holders: 54_100, ageHours: 1_400, aiScore: 68, risk: "Medium", signal: "Watch" },
  { symbol: "GIGA", name: "Gigachad", price: 0.041, change24h: -11.7, volume24h: 12_400_000, liquidity: 3_100_000, mcap: 39_000_000, holders: 21_800, ageHours: 4_200, aiScore: 51, risk: "Medium", signal: "Watch" },
  { symbol: "PNUT", name: "Peanut", price: 0.612, change24h: 6.3, volume24h: 140_000_000, liquidity: 22_000_000, mcap: 610_000_000, holders: 120_900, ageHours: 900, aiScore: 71, risk: "Medium", signal: "Buy" },
  { symbol: "RUGZ", name: "Rugzilla", price: 0.000412, change24h: 312.5, volume24h: 2_100_000, liquidity: 48_000, mcap: 410_000, holders: 612, ageHours: 3, aiScore: 12, risk: "High", signal: "Avoid" },
  { symbol: "FROGE", name: "Froge Sol", price: 0.0031, change24h: 88.2, volume24h: 870_000, liquidity: 210_000, mcap: 3_100_000, holders: 2_410, ageHours: 11, aiScore: 44, risk: "High", signal: "Watch" },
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
