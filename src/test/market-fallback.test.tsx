import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TokenScanner } from "@/components/dashboard";

// The live feed failed upstream: the server reports DEMO and the scanner must
// keep rendering the sample tokens instead of an empty list.
vi.mock("@/hooks/use-market-data", () => ({
  useLiveMarket: () => ({
    data: {
      source: "DEMO",
      tokens: [],
      market: null,
      updatedAt: "2026-12-02T00:00:00.000Z",
      reason: "upstream down",
    },
  }),
  useTokenDetail: () => ({ data: undefined }),
}));
vi.mock("@/components/token-chart", () => ({ TokenChart: () => null }));
afterEach(cleanup);

describe("demo fallback", () => {
  it("keeps the sample scanner and a DEMO DATA badge when the live feed fails", () => {
    render(<TokenScanner />);
    expect(screen.getAllByText("DEMO DATA").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Open BONK chart" })).toBeTruthy();
    expect(screen.queryByText("No tokens match.")).toBeNull();
  });
});
