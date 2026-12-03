// Freshness is judged from when the data was fetched upstream, never from when
// the UI happened to read it. Kept in step with engine/config.js marketData.

export const STALE_AFTER_MS = 60_000;

export type Freshness = {
  state: "FRESH" | "STALE" | "UNKNOWN";
  fresh: boolean;
  ageMs: number | null;
  maxAgeMs: number;
  reason: string | null;
};

export function assessFreshness(
  dataAsOf: string | null | undefined,
  now = Date.now(),
  maxAgeMs = STALE_AFTER_MS,
): Freshness {
  const asOfMs = typeof dataAsOf === "string" ? Date.parse(dataAsOf) : NaN;

  if (!Number.isFinite(asOfMs)) {
    return {
      state: "UNKNOWN",
      fresh: false,
      ageMs: null,
      maxAgeMs,
      reason: "Market data has no usable timestamp.",
    };
  }

  const ageMs = Math.max(0, now - asOfMs);
  const fresh = ageMs <= maxAgeMs;

  return {
    state: fresh ? "FRESH" : "STALE",
    fresh,
    ageMs,
    maxAgeMs,
    reason: fresh ? null : `Market data is ${Math.round(ageMs / 1000)}s old (limit ${maxAgeMs / 1000}s).`,
  };
}
