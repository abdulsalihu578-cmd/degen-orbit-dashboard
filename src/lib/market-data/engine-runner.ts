// Server-only bridge: feeds the dashboard's live snapshot into the paper
// trading engine. One engine instance keeps paper positions in server memory.

import { PaperTradingEngine, type EngineCycleResult } from "../../../engine/paper-orchestrator.js";
import { loadMarketFeed } from "./feed";

// Matches the dashboard's default paper starting balance ($1,000 virtual).
const paperEngine = new PaperTradingEngine({ startingCapital: 1000 });

export async function runEngineCycle(): Promise<EngineCycleResult> {
  const feed = await loadMarketFeed();
  return paperEngine.runCycle(feed);
}

export type { EngineCycleResult, EngineDecision } from "../../../engine/paper-orchestrator.js";
