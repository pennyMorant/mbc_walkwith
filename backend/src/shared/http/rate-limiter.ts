export type RateLimitDecision = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
};

export type BoundedRateLimiterOptions = {
  windowMs: number;
  limit: number;
  maxBuckets?: number | undefined;
};

type RateLimitBucket = {
  count: number;
  resetAtMs: number;
};

const defaultMaxBuckets = 10_000;

export class BoundedFixedWindowRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly maxBuckets: number;
  private lastPrunedAtMs = 0;

  constructor(private readonly options: BoundedRateLimiterOptions) {
    this.maxBuckets = Math.max(options.maxBuckets ?? defaultMaxBuckets, 1);
  }

  check(key: string, nowMs = Date.now()): RateLimitDecision {
    const { limit, windowMs } = this.options;
    if (limit <= 0 || windowMs <= 0) {
      return unlimitedDecision(nowMs, Math.max(windowMs, 0));
    }

    this.pruneExpiredBuckets(nowMs, windowMs);
    const bucket = this.currentBucket(key, nowMs, windowMs);
    if (bucket.count >= limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAt: new Date(bucket.resetAtMs).toISOString(),
        retryAfterSeconds: retryAfterSeconds(bucket.resetAtMs, nowMs)
      };
    }

    bucket.count += 1;
    return {
      allowed: true,
      limit,
      remaining: Math.max(limit - bucket.count, 0),
      resetAt: new Date(bucket.resetAtMs).toISOString(),
      retryAfterSeconds: 0
    };
  }

  reset(key: string) {
    this.buckets.delete(key);
  }

  bucketCountForTest(): number {
    return this.buckets.size;
  }

  private currentBucket(
    key: string,
    nowMs: number,
    windowMs: number
  ): RateLimitBucket {
    const existing = this.buckets.get(key);
    if (existing && existing.resetAtMs > nowMs) {
      return existing;
    }
    if (existing) {
      this.buckets.delete(key);
    }

    if (this.buckets.size >= this.maxBuckets) {
      this.pruneExpiredBuckets(nowMs, 0);
    }
    while (this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.buckets.delete(oldestKey);
    }

    const bucket: RateLimitBucket = {
      count: 0,
      resetAtMs: nowMs + windowMs
    };
    this.buckets.set(key, bucket);
    return bucket;
  }

  private pruneExpiredBuckets(nowMs: number, minIntervalMs: number) {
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

export function applyRateLimitHeaders(
  reply: { header(name: string, value: string): unknown },
  decision: RateLimitDecision
) {
  if (decision.limit > 0) {
    reply.header("x-ratelimit-limit", String(decision.limit));
    reply.header("x-ratelimit-remaining", String(decision.remaining));
    reply.header("x-ratelimit-reset", decision.resetAt);
  }
  if (!decision.allowed) {
    reply.header("retry-after", String(decision.retryAfterSeconds));
  }
}

function unlimitedDecision(nowMs: number, windowMs: number): RateLimitDecision {
  return {
    allowed: true,
    limit: 0,
    remaining: Number.MAX_SAFE_INTEGER,
    resetAt: new Date(nowMs + windowMs).toISOString(),
    retryAfterSeconds: 0
  };
}

function retryAfterSeconds(resetAtMs: number, nowMs: number): number {
  return Math.max(Math.ceil((resetAtMs - nowMs) / 1000), 1);
}
