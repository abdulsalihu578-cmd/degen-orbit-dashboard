// Server-side price history built only from snapshots the feed actually
// observed, so short-window changes are measured rather than invented.
// A window with no observation old enough reports null.

type Sample = { at: number; price: number };

export class PriceHistory {
  private samples = new Map<string, Sample[]>();

  constructor(private maxAgeMs = 3_600_000) {}

  record(address: string, price: number, now = Date.now()): void {
    if (!address || !Number.isFinite(price) || price <= 0) return;
    const list = this.samples.get(address) ?? [];
    list.push({ at: now, price });
    const cutoff = now - this.maxAgeMs;
    const kept = list.filter((sample) => sample.at >= cutoff);
    this.samples.set(address, kept);
  }

  change(
    address: string,
    windowMs: number,
    currentPrice: number,
    now = Date.now(),
  ): number | null {
    const list = this.samples.get(address);
    if (!list?.length || !Number.isFinite(currentPrice) || currentPrice <= 0) return null;
    const cutoff = now - windowMs;
    let baseline: Sample | null = null;
    for (const sample of list) if (sample.at <= cutoff) baseline = sample;
    if (!baseline || baseline.price <= 0) return null;
    return ((currentPrice - baseline.price) / baseline.price) * 100;
  }

  clear(): void {
    this.samples.clear();
  }
}
