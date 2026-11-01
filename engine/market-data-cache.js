export class MarketDataCache {
  constructor(ttlMs = 5000) {
    this.ttlMs = ttlMs;
    this.cache = new Map();
  }

  set(token, data) {
    this.cache.set(token, {
      data,
      expiresAt: Date.now() + this.ttlMs
    });
  }

  get(token) {
    const item = this.cache.get(token);

    if (!item || Date.now() >= item.expiresAt) {
      this.cache.delete(token);
      return null;
    }

    return item.data;
  }

  clear() {
    this.cache.clear();
  }
}
