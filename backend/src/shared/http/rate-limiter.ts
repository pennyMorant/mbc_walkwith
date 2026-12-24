import type { RateLimitStore } from "./rate_limit_store.js";

export type RateLimitDecision = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
};

export type FixedWindowRateLimiterOptions = {
  /** Prefix that keeps this limiter's keys apart from every other limiter in the shared store. */
  namespace: string;
  windowMs: number;
  limit: number;
  store: RateLimitStore;
};

/**
 * Fixed-window limiter whose counters live in a {@link RateLimitStore}, so the
 * same limit holds across every API process that shares the store.
 */
export class FixedWindowRateLimiter {
  constructor(private readonly options: FixedWindowRateLimiterOptions) {}

  async check(key: string, nowMs = Date.now()): Promise<RateLimitDecision> {
    const { limit, windowMs, store } = this.options;
    if (limit <= 0 || windowMs <= 0) {
      return unlimitedDecision(nowMs, Math.max(windowMs, 0));
    }

    const { count, resetAtMs } = await store.consume(
      this.storeKey(key),
      { limit, windowMs },
      nowMs
    );
    const resetAt = new Date(resetAtMs).toISOString();
    if (count > limit) {
      return {
        allowed: false,
        limit,
        remaining: 0,
        resetAt,
        retryAfterSeconds: retryAfterSeconds(resetAtMs, nowMs)
      };
    }
    return {
      allowed: true,
      limit,
      remaining: Math.max(limit - count, 0),
      resetAt,
      retryAfterSeconds: 0
    };
  }

  async reset(key: string) {
    await this.options.store.reset(this.storeKey(key));
  }

  private storeKey(key: string) {
    return `${this.options.namespace}:${key}`;
  }
}

/** Picks the check that should drive headers: a denial first, else the lowest remaining. */
export function mostRestrictiveRateLimitCheck<
  T extends { decision: RateLimitDecision }
>(first: T, second: T): T {
  if (!first.decision.allowed) {
    return first;
  }
  if (!second.decision.allowed) {
    return second;
  }
  return second.decision.remaining < first.decision.remaining ? second : first;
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
