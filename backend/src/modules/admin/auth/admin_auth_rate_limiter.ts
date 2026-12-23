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
  refreshIpLimit: number;
  accountLimit: number;
  maxBuckets?: number;
};

export type AdminAuthRateLimitCheck = {
  decision: RateLimitDecision;
  dimension: AdminAuthRateLimitDimension;
};

export class AdminAuthRateLimiter {
  private readonly ipLimiter: BoundedFixedWindowRateLimiter;
  private readonly refreshIpLimiter: BoundedFixedWindowRateLimiter;
  private readonly accountLimiter: BoundedFixedWindowRateLimiter;

  constructor(options: AdminAuthRateLimiterOptions) {
    this.ipLimiter = new BoundedFixedWindowRateLimiter({
      windowMs: options.windowMs,
      limit: options.ipLimit,
      maxBuckets: options.maxBuckets
    });
    // Refresh runs about once per access-token lifetime for every open admin
    // tab, so staff sharing one office IP need a higher ceiling than login.
    this.refreshIpLimiter = new BoundedFixedWindowRateLimiter({
      windowMs: options.windowMs,
      limit: options.refreshIpLimit,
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
    const limiter = action === "refresh" ? this.refreshIpLimiter : this.ipLimiter;
    return {
      dimension: "ip",
      decision: limiter.check(`${action}:ip:${ipAddress}`, nowMs)
    };
  }

  checkAccount(
    action: AdminAuthRateLimitAction,
    email: string,
    nowMs = Date.now()
  ): AdminAuthRateLimitCheck {
    return {
      dimension: "account",
      decision: this.accountLimiter.check(
        accountKey(action, email),
        nowMs
      )
    };
  }

  /** Clears the account counter after a successful sign-in. */
  resetAccount(action: AdminAuthRateLimitAction, email: string) {
    this.accountLimiter.reset(accountKey(action, email));
  }
}

function accountKey(action: AdminAuthRateLimitAction, email: string) {
  return `${action}:account:${email.trim().toLowerCase()}`;
}

/** Picks the check that should drive headers: a denial first, else the lowest remaining. */
export function mostRestrictiveAdminAuthCheck(
  first: AdminAuthRateLimitCheck,
  second: AdminAuthRateLimitCheck
): AdminAuthRateLimitCheck {
  if (!first.decision.allowed) {
    return first;
  }
  if (!second.decision.allowed) {
    return second;
  }
  return second.decision.remaining < first.decision.remaining ? second : first;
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
