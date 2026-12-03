// Server-only helpers for public market-data APIs: TTL cache, request coalescing,
// stale-on-error reuse and a sliding-window rate limiter.
// Nothing here may run in the browser; every caller lives behind a server function.

export class RateLimitError extends Error {
  constructor(key: string) {
    super(`Rate limit reached for ${key}`);
    this.name = "RateLimitError";
  }
}

type CacheEntry = { value: unknown; expiresAt: number; storedAt: number };
type Bucket = { windowStart: number; count: number };

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();
const buckets = new Map<string, Bucket>();
const MAX_CACHE_ENTRIES = 250;

export function resetMarketDataState() {
  cache.clear();
  inflight.clear();
  buckets.clear();
}

export function readServerEnv(name: string): string | undefined {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env?.[name];
}

export function takeRateToken(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.windowStart >= windowMs) {
    buckets.set(key, { windowStart: now, count: 1 });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

function store(key: string, value: unknown, ttlMs: number) {
  if (!cache.has(key) && cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].storedAt - b[1].storedAt)[0];
    if (oldest) cache.delete(oldest[0]);
  }
  const now = Date.now();
  cache.set(key, { value, expiresAt: now + ttlMs, storedAt: now });
}

export type CachedValue<T> = { value: T; storedAt: number };

// Serves a cached value while fresh, reuses a stale value when the upstream call
// fails inside `staleTtlMs`, and coalesces concurrent loads for the same key.
// `storedAt` is the real upstream fetch time, so a reused stale entry can still
// be reported as stale to callers that need to detect ageing data.
export function cachedEntry<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  staleTtlMs = ttlMs * 20,
): Promise<CachedValue<T>> {
  const entry = cache.get(key);
  if (entry && entry.expiresAt > Date.now()) {
    return Promise.resolve({ value: entry.value as T, storedAt: entry.storedAt });
  }
  const pending = inflight.get(key);
  if (pending) return pending as Promise<CachedValue<T>>;
  const request = loader()
    .then((value) => {
      store(key, value, ttlMs);
      return { value, storedAt: Date.now() };
    })
    .catch((error: unknown) => {
      if (entry && Date.now() - entry.storedAt <= staleTtlMs) {
        return { value: entry.value as T, storedAt: entry.storedAt };
      }
      throw error;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, request);
  return request;
}

export function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  staleTtlMs?: number,
): Promise<T> {
  return cachedEntry(key, ttlMs, loader, staleTtlMs).then((entry) => entry.value);
}

export type FetchJsonOptions = {
  key: string;
  limit: number;
  windowMs: number;
  timeoutMs?: number;
  method?: "GET" | "POST";
  body?: string;
};

export async function fetchJson<T>(url: string, options: FetchJsonOptions): Promise<T> {
  if (!takeRateToken(options.key, options.limit, options.windowMs))
    throw new RateLimitError(options.key);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        accept: "application/json",
        ...(options.body ? { "content-type": "application/json" } : {}),
      },
      ...(options.body ? { body: options.body } : {}),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${options.key} responded ${response.status}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isSolanaAddress(value: string): boolean {
  return BASE58_ADDRESS.test(value.trim());
}
