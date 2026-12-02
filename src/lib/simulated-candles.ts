import type { Token } from "./mock-data";

export const chartTimeframes = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "24h": 86400 } as const;
export type ChartTimeframe = keyof typeof chartTimeframes;
export type SimulatedCandle = { time: number; open: number; high: number; low: number; close: number; volume: number };

// Fixed sample clock and deterministic prices: no market requests or live updates.
export function simulatedCandles(token: Token, timeframe: ChartTimeframe): SimulatedCandle[] {
  const interval = chartTimeframes[timeframe];
  const end = Math.floor(Date.UTC(2026, 10, 1, 6) / 1000 / interval) * interval;
  const ageHours = token.ageHours ?? 24;
  const count = Math.max(1, Math.min(60, Math.floor(ageHours * 3600 / interval)));
  const seed = [...token.symbol].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const drift = Math.max(-0.2, Math.min(0.3, token.change24h / 100)) * Math.min(count * interval / 86400, 1);
  const closes = Array.from({ length: count }, (_, i) => token.price * (1 - drift * (1 - (i + 1) / count) + (Math.sin((i + seed) * 1.7) - Math.sin((count - 1 + seed) * 1.7)) * 0.012));
  return closes.map((close, i) => {
    const open = closes[i - 1] ?? close * (1 - drift / count - 0.006);
    const wick = token.price * (0.004 + Math.abs(Math.sin(i + seed)) * 0.008);
    return { time: end - (count - 1 - i) * interval, open, close, high: Math.max(open, close) + wick, low: Math.max(token.price * 0.001, Math.min(open, close) - wick), volume: Math.round(token.volume24h * interval / 86400 * (0.5 + Math.abs(Math.cos(i * 2.1 + seed)))) };
  });
}