import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chartTimeframes, simulatedCandles } from "@/lib/simulated-candles";
import { tokens } from "@/lib/mock-data";
import { TokenScanner } from "@/components/dashboard";

vi.mock("@/components/token-chart", () => ({ TokenChart: ({ token, onClose }: { token: { symbol: string }; onClose: () => void }) => <div role="dialog" aria-label={token.symbol}><button onClick={onClose}>Close chart</button></div> }));
// Scanner tests use the demo fallback, so no live market request is made.
vi.mock("@/hooks/use-market-data", () => ({ useLiveMarket: () => ({ data: undefined }), useTokenDetail: () => ({ data: undefined }) }));
afterEach(cleanup);

describe("On-demand scanner charts", () => {
  it("starts hidden, opens the selected token, and hides again on close", () => {
    render(<TokenScanner />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open BONK chart" }));
    expect(screen.getByRole("dialog", { name: "BONK" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close chart" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("View Chart selects its own token", () => {
    render(<TokenScanner />);
    fireEvent.click(screen.getByRole("button", { name: "View Chart for WIF" }));
    expect(screen.getByRole("dialog", { name: "WIF" })).toBeTruthy();
  });
});

describe("Simulated chart data", () => {
  for (const [timeframe, seconds] of [["1m", 60], ["5m", 300], ["15m", 900], ["1h", 3600], ["24h", 86400]] as const) {
    it(`${timeframe} produces candles ${seconds} seconds apart`, () => {
      const token = tokens.find(t => t.symbol === "BONK");
      if (!token) throw new Error("Missing sample token");
      const candles = simulatedCandles(token, timeframe);
      expect(chartTimeframes[timeframe]).toBe(seconds);
      const first = candles[0];
      const second = candles[1];
      if (!first || !second) throw new Error("Expected at least two candles");
      expect(second.time - first.time).toBe(seconds);
      expect(candles.at(-1)?.close).toBe(token.price);
      expect(simulatedCandles(token, timeframe)).toEqual(candles);
      for (const c of candles) {
        expect(c.low).toBeGreaterThan(0);
        expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
        expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close));
        expect(c.volume).toBeGreaterThan(0);
      }
    });
  }
});