/**
 * Shared fixed-window counter storage for every backend rate limiter.
 *
 * Production uses the Postgres store so all API processes and hosts share one
 * count per key. The in-memory store exists for mock-data mode and tests only;
 * it is never shared between processes.
 */
export type RateLimitWindow = {
  limit: number;
  windowMs: number;
};

export type RateLimitConsumeResult = {
  /** Requests counted in the current window, including this one, capped at limit + 1. */
  count: number;
  resetAtMs: number;
};

export interface RateLimitStore {
  consume(
    key: string,
    window: RateLimitWindow,
    nowMs: number
  ): Promise<RateLimitConsumeResult>;
  reset(key: string): Promise<void>;
}

type InMemoryBucket = {
  count: number;
  resetAtMs: number;
};

const defaultMaxBuckets = 10_000;

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, InMemoryBucket>();
  private readonly maxBuckets: number;
  private lastPrunedAtMs = 0;

  constructor(options: { maxBuckets?: number } = {}) {
    this.maxBuckets = Math.max(options.maxBuckets ?? defaultMaxBuckets, 1);
  }

  async consume(
    key: string,
    window: RateLimitWindow,
    nowMs: number
  ): Promise<RateLimitConsumeResult> {
    this.pruneExpired(nowMs, window.windowMs);
    const bucket = this.currentBucket(key, nowMs, window.windowMs);
    bucket.count = Math.min(bucket.count + 1, window.limit + 1);
    return { count: bucket.count, resetAtMs: bucket.resetAtMs };
  }

  async reset(key: string) {
    this.buckets.delete(key);
  }

  bucketCountForTest(): number {
    return this.buckets.size;
  }

  private currentBucket(key: string, nowMs: number, windowMs: number) {
    const existing = this.buckets.get(key);
    if (existing && existing.resetAtMs > nowMs) {
      return existing;
    }
    if (existing) {
      this.buckets.delete(key);
    }
    if (this.buckets.size >= this.maxBuckets) {
      this.pruneExpired(nowMs, 0);
    }
    while (this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.buckets.delete(oldestKey);
    }
    const bucket: InMemoryBucket = { count: 0, resetAtMs: nowMs + windowMs };
    this.buckets.set(key, bucket);
    return bucket;
  }

  private pruneExpired(nowMs: number, minIntervalMs: number) {
    if (minIntervalMs > 0 && nowMs - this.lastPrunedAtMs < minIntervalMs) {
      return;
    }
    this.lastPrunedAtMs = nowMs;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAtMs <= nowMs) {
        this.buckets.delete(key);
      }
    }
  }
}
