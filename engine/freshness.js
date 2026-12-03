import CONFIG from "./config.js";

export const STALE_AFTER_MS = CONFIG.marketData.maxAgeMs;

// Freshness is judged from when the data was actually fetched upstream, never
// from when the engine happened to read it out of a cache.
export function assessFreshness(
  dataAsOf,
  now = Date.now(),
  maxAgeMs = STALE_AFTER_MS
) {
  const asOfMs = typeof dataAsOf === "string" ? Date.parse(dataAsOf) : dataAsOf;

  if (!Number.isFinite(asOfMs)) {
    return {
      state: "UNKNOWN",
      fresh: false,
      ageMs: null,
      maxAgeMs,
      reason: "Market data has no usable timestamp."
    };
  }

  const ageMs = Math.max(0, now - asOfMs);
  const fresh = ageMs <= maxAgeMs;

  return {
    state: fresh ? "FRESH" : "STALE",
    fresh,
    ageMs,
    maxAgeMs,
    reason: fresh
      ? null
      : `Market data is ${Math.round(ageMs / 1000)}s old (limit ${Math.round(maxAgeMs / 1000)}s).`
  };
}
