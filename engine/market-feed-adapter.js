// Maps a dashboard market snapshot into the shape the paper-trading engine
// expects. Only observed values are copied over: holder, developer and
// liquidity-lock fields stay null unless a caller supplies explicit
// observations, so nothing is ever invented.

const UNVERIFIED_FIELDS = [
  "priceChange5m",
  "priceChange1h",
  "holderCount",
  "top10HolderPercent",
  "developerHoldingPercent",
  "liquidityLocked"
];

const pick = (overrides, field) =>
  overrides[field] === undefined ? null : overrides[field];

export function toEngineTick(token, overrides = {}) {
  const tick = {
    tokenAddress: token?.address ?? null,
    symbol: token?.symbol ?? null,
    priceUSD: Number(token?.price),
    liquidityUSD: Number(token?.liquidity),
    volume24hUSD: Number(token?.volume24h),
    marketCapUSD: Number(token?.mcap),
    priceChange5m: pick(overrides, "priceChange5m"),
    priceChange1h: pick(overrides, "priceChange1h"),
    holderCount: pick(overrides, "holderCount"),
    top10HolderPercent: pick(overrides, "top10HolderPercent"),
    developerHoldingPercent: pick(overrides, "developerHoldingPercent"),
    liquidityLocked: pick(overrides, "liquidityLocked"),
    source: token?.source === "LIVE" ? "LIVE" : "DEMO"
  };

  const unverified = UNVERIFIED_FIELDS.filter(
    (field) => tick[field] === null
  );

  tick.risk = { verified: unverified.length === 0, unverified };

  return tick;
}
