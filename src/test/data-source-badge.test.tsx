import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DataSourceBadge } from "@/components/data-source-badge";

afterEach(cleanup);

describe("data source badge", () => {
  it("marks live data as LIVE with its update time", () => {
    render(<DataSourceBadge source="LIVE" updatedAt="2026-12-03T20:00:00.000Z" stale={false} />);
    expect(screen.getByText(/^LIVE/)).toBeTruthy();
  });

  it("marks live but aged data as STALE", () => {
    render(<DataSourceBadge source="LIVE" updatedAt="2026-12-03T20:00:00.000Z" stale />);
    expect(screen.getByText(/^STALE/)).toBeTruthy();
    expect(screen.queryByText(/^LIVE/)).toBeNull();
  });

  it("keeps the demo badge for sample data", () => {
    render(<DataSourceBadge source="DEMO" />);
    expect(screen.getByText("DEMO DATA")).toBeTruthy();
  });
});
