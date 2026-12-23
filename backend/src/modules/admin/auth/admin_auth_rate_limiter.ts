import {
  FixedWindowRateLimiter,
  applyRateLimitHeaders,
  type RateLimitDecision
} from "../../../shared/http/rate-limiter.js";
import type { RateLimitStore } from "../../../shared/http/rate_limit_store.js";
import { adminAuthRateLimitExceeded } from "./admin-auth-errors.js";

export type AdminAuthRateLimitAction = "login" | "refresh";
export type AdminAuthRateLimitDimension = "ip" | "account";

export type AdminAuthRateLimiterOptions = {
  windowMs: number;
  ipLimit: number;
  refreshIpLimit: number;
  accountLimit: number;
  store: RateLimitStore;
};

export type AdminAuthRateLimitCheck = {
  decision: RateLimitDecision;
  dimension: AdminAuthRateLimitDimension;
};

export class AdminAuthRateLimiter {
  private readonly ipLimiter: FixedWindowRateLimiter;
  private readonly refreshIpLimiter: FixedWindowRateLimiter;
  private readonly accountLimiter: FixedWindowRateLimiter;

  constructor(options: AdminAuthRateLimiterOptions) {
    this.ipLimiter = new FixedWindowRateLimiter({
      namespace: "admin_auth:ip",
      windowMs: options.windowMs,
      limit: options.ipLimit,
      store: options.store
    });
    // Refresh runs about once per access-token lifetime for every open admin
    // tab, so staff sharing one office IP need a higher ceiling than login.
    this.refreshIpLimiter = new FixedWindowRateLimiter({
      namespace: "admin_auth:refresh_ip",
      windowMs: options.windowMs,
      limit: options.refreshIpLimit,
      store: options.store
    });
    this.accountLimiter = new FixedWindowRateLimiter({
      namespace: "admin_auth:account",
      windowMs: options.windowMs,
      limit: options.accountLimit,
      store: options.store
    });
  }

  async checkIp(
    action: AdminAuthRateLimitAction,
    ipAddress: string,
    nowMs = Date.now()
  ): Promise<AdminAuthRateLimitCheck> {
    const limiter = action === "refresh" ? this.refreshIpLimiter : this.ipLimiter;
    return {
      dimension: "ip",
      decision: await limiter.check(`${action}:${ipAddress}`, nowMs)
    };
  }

  async checkAccount(
    action: AdminAuthRateLimitAction,
    email: string,
    nowMs = Date.now()
  ): Promise<AdminAuthRateLimitCheck> {
    return {
      dimension: "account",
      decision: await this.accountLimiter.check(accountKey(action, email), nowMs)
    };
  }

  /** Clears the account counter after a successful sign-in. */
  async resetAccount(action: AdminAuthRateLimitAction, email: string) {
    await this.accountLimiter.reset(accountKey(action, email));
  }
}

function accountKey(action: AdminAuthRateLimitAction, email: string) {
  return `${action}:${email.trim().toLowerCase()}`;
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
