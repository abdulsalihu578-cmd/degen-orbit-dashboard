import type { EngineTick } from "./paper-orchestrator.js";

export type EngineTickOverrides = Partial<
  Pick<
    EngineTick,
    | "priceChange5m"
    | "priceChange1h"
    | "holderCount"
    | "top10HolderPercent"
    | "developerHoldingPercent"
    | "liquidityLocked"
  >
>;

export function toEngineTick(
  token: unknown,
  overrides?: EngineTickOverrides,
): EngineTick;
