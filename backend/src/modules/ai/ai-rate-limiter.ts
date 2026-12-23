import {
  FixedWindowRateLimiter,
  applyRateLimitHeaders,
  type RateLimitDecision
} from "../../shared/http/rate-limiter.js";
import type { RateLimitStore } from "../../shared/http/rate_limit_store.js";
import { aiRateLimitExceeded } from "./ai-errors.js";

export type AiRateLimitScope = "admin" | "member";

export type AiRateLimitDecision = RateLimitDecision;

type AiRateLimiterOptions = {
  windowMs: number;
  adminLimit: number;
  memberLimit: number;
  store: RateLimitStore;
};

export class AiRateLimiter {
  private readonly adminLimiter: FixedWindowRateLimiter;
  private readonly memberLimiter: FixedWindowRateLimiter;

  constructor(options: AiRateLimiterOptions) {
    this.adminLimiter = new FixedWindowRateLimiter({
      namespace: "ai:admin",
      windowMs: options.windowMs,
      limit: options.adminLimit,
      store: options.store
    });
    this.memberLimiter = new FixedWindowRateLimiter({
      namespace: "ai:member",
      windowMs: options.windowMs,
      limit: options.memberLimit,
      store: options.store
    });
  }

  check(
    scope: AiRateLimitScope,
    actorId: string,
    nowMs = Date.now()
  ): Promise<AiRateLimitDecision> {
    const limiter = scope === "admin" ? this.adminLimiter : this.memberLimiter;
    return limiter.check(actorId, nowMs);
  }
}

export function enforceAiRateLimit(
  reply: { header(name: string, value: string): unknown },
  decision: AiRateLimitDecision,
  scope: AiRateLimitScope
) {
  applyRateLimitHeaders(reply, decision);
  if (!decision.allowed) {
    throw aiRateLimitExceeded({ scope, ...decision });
  }
}
