import { describe, expect, it } from "vitest";
import { LIVE_TRADING_ENABLED, isEngineConfigured, parseStartingBalance } from "@/lib/engine-api";
describe("engine integration", () => {
  it("defaults paper starting balance to $1,000", () => { expect(parseStartingBalance(undefined)).toBe(1000); expect(parseStartingBalance("abc")).toBe(1000); });
  it("accepts a configured starting balance", () => { expect(parseStartingBalance("250")).toBe(250); });
  it("keeps live trading disabled", () => { expect(LIVE_TRADING_ENABLED).toBe(false); });
  it("is not connected without an engine URL", () => { expect(isEngineConfigured()).toBe(false); });
});
