import {
  FixedWindowRateLimiter,
  applyRateLimitHeaders,
  type RateLimitDecision
} from "../../../shared/http/rate-limiter.js";
import type { RateLimitStore } from "../../../shared/http/rate_limit_store.js";
import { memberAuthRateLimitExceeded } from "./member-auth-errors.js";

export type MemberAuthRateLimitAction =
  | "register"
  | "login"
  | "firebase"
  | "password_reset_request"
  | "password_reset_confirm"
  | "verify_code";

type MemberAuthRateLimiterOptions = {
  windowMs: number;
  limit: number;
  store: RateLimitStore;
};

export type MemberAuthRateLimitDecision = RateLimitDecision;

export class MemberAuthRateLimiter {
  private readonly limiter: FixedWindowRateLimiter;

  constructor(options: MemberAuthRateLimiterOptions) {
    this.limiter = new FixedWindowRateLimiter({
      namespace: "member_auth",
      windowMs: options.windowMs,
      limit: options.limit,
      store: options.store
    });
  }

  check(
    action: MemberAuthRateLimitAction,
    clientKey: string,
    nowMs = Date.now()
  ): Promise<MemberAuthRateLimitDecision> {
    return this.limiter.check(`${action}:${clientKey}`, nowMs);
  }
}

export function enforceMemberAuthRateLimit(
  reply: { header(name: string, value: string): unknown },
  decision: MemberAuthRateLimitDecision,
  action: MemberAuthRateLimitAction
) {
  applyRateLimitHeaders(reply, decision);
  if (!decision.allowed) {
    throw memberAuthRateLimitExceeded({ action, ...decision });
  }
}
