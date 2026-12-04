// Integration contract for the external JavaScript trading engine.
// No engine is connected until VITE_TRADING_ENGINE_URL is set. Live trading is always disabled here.

export type EnginePortfolio = { cashUsd: number; equityUsd: number; realizedPnlUsd: number; unrealizedPnlUsd: number; positions: { symbol: string; amount: number; valueUsd: number }[] };
export type EngineSignal = { id: string; symbol: string; action: "BUY" | "SELL" | "HOLD"; confidence: number; reason: string; createdAt: string };
export type EngineRiskStatus = { level: "GREEN" | "YELLOW" | "RED"; message: string; updatedAt: string };
export type EngineTrade = { id: string; symbol: string; side: "BUY" | "SELL"; amount: number; priceUsd: number; mode: "paper"; executedAt: string };

export const LIVE_TRADING_ENABLED = false as const;

// Virtual paper bankroll. Phase 3 raises the default to $1,000 so position
// sizing, drawdown and copy-fidelity numbers are meaningful.
export const DEFAULT_PAPER_STARTING_BALANCE = 1000;

export function parseStartingBalance(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_PAPER_STARTING_BALANCE;
}

export const engineConfig = {
  baseUrl: (import.meta.env["VITE_TRADING_ENGINE_URL"] as string | undefined)?.replace(/\/$/, "") || null,
  paperStartingBalance: parseStartingBalance(import.meta.env["VITE_PAPER_STARTING_BALANCE"]),
};

export const isEngineConfigured = () => engineConfig.baseUrl !== null;

async function get<T>(path: string): Promise<T> {
  if (!engineConfig.baseUrl) throw new Error("Trading engine not connected");
  const res = await fetch(`${engineConfig.baseUrl}${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Engine responded ${res.status}`);
  return res.json() as Promise<T>;
}

// Expected engine endpoints (read-only).
export const engineApi = {
  portfolio: () => get<EnginePortfolio>("/portfolio"),
  signals: () => get<EngineSignal[]>("/signals"),
  risk: () => get<EngineRiskStatus>("/risk"),
  trades: () => get<EngineTrade[]>("/trades"),
};

export const engineQuery = <K extends keyof typeof engineApi>(key: K) => ({
  queryKey: ["engine", key] as const,
  queryFn: engineApi[key] as () => ReturnType<(typeof engineApi)[K]>,
  enabled: isEngineConfigured(),
  retry: false,
  refetchInterval: 15_000,
});
