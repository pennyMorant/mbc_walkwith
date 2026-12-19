import {
  BoundedFixedWindowRateLimiter,
  applyRateLimitHeaders,
  type RateLimitDecision
} from "../../../shared/http/rate-limiter.js";
import { adminAuthRateLimitExceeded } from "./admin-auth-errors.js";

export type AdminAuthRateLimitAction = "login" | "refresh";
export type AdminAuthRateLimitDimension = "ip" | "account";

export type AdminAuthRateLimiterOptions = {
  windowMs: number;
  ipLimit: number;
  accountLimit: number;
  maxBuckets?: number;
};

export type AdminAuthRateLimitCheck = {
  decision: RateLimitDecision;
  dimension: AdminAuthRateLimitDimension;
};

export class AdminAuthRateLimiter {
  private readonly ipLimiter: BoundedFixedWindowRateLimiter;
  private readonly accountLimiter: BoundedFixedWindowRateLimiter;

  constructor(options: AdminAuthRateLimiterOptions) {
    this.ipLimiter = new BoundedFixedWindowRateLimiter({
      windowMs: options.windowMs,
      limit: options.ipLimit,
      maxBuckets: options.maxBuckets
    });
    this.accountLimiter = new BoundedFixedWindowRateLimiter({
      windowMs: options.windowMs,
      limit: options.accountLimit,
      maxBuckets: options.maxBuckets
    });
  }

  checkIp(
    action: AdminAuthRateLimitAction,
    ipAddress: string,
    nowMs = Date.now()
  ): AdminAuthRateLimitCheck {
    return {
      dimension: "ip",
      decision: this.ipLimiter.check(`${action}:ip:${ipAddress}`, nowMs)
    };
  }

  checkAccount(
    action: AdminAuthRateLimitAction,
    email: string,
    nowMs = Date.now()
  ): AdminAuthRateLimitCheck {
    const normalizedEmail = email.trim().toLowerCase();
    return {
      dimension: "account",
      decision: this.accountLimiter.check(
        `${action}:account:${normalizedEmail}`,
        nowMs
      )
    };
  }
}

export function enforceAdminAuthRateLimit(
  reply: { header(name: string, value: string): unknown },
  check: AdminAuthRateLimitCheck,
  action: AdminAuthRateLimitAction
) {
  applyRateLimitHeaders(reply, check.decision);
  if (!check.decision.allowed) {
    throw adminAuthRateLimitExceeded({
      action,
      dimension: check.dimension,
      ...check.decision
    });
  }
}
