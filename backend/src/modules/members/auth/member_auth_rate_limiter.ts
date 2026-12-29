import {
  FixedWindowRateLimiter,
  applyRateLimitHeaders,
  mostRestrictiveRateLimitCheck,
  type RateLimitDecision
} from "../../../shared/http/rate-limiter.js";
import type { RateLimitStore } from "../../../shared/http/rate_limit_store.js";
import { memberAuthRateLimitExceeded } from "./member-auth-errors.js";
import { normalizeMemberEmail } from "./member_registration_input.js";

export type MemberAuthRateLimitAction =
  | "register"
  | "login"
  | "firebase"
  | "password_reset_request"
  | "password_reset_confirm"
  | "verify_code"
  | "account_deletion_request"
  | "account_deletion_confirm";

type MemberAuthRateLimiterOptions = {
  windowMs: number;
  /** Per account (email) and action, from any address. */
  accountLimit: number;
  /**
   * Per address and action. Church Wi-Fi puts many members on one address,
   * so this must stay well above `accountLimit`.
   */
  ipLimit: number;
  store: RateLimitStore;
};

export type MemberAuthRateLimitCheck = {
  decision: RateLimitDecision;
  dimension: "ip" | "account";
};

export class MemberAuthRateLimiter {
  private readonly ipLimiter: FixedWindowRateLimiter;
  private readonly accountLimiter: FixedWindowRateLimiter;

  constructor(options: MemberAuthRateLimiterOptions) {
    this.ipLimiter = new FixedWindowRateLimiter({
      namespace: "member_auth:ip",
      windowMs: options.windowMs,
      limit: options.ipLimit,
      store: options.store
    });
    this.accountLimiter = new FixedWindowRateLimiter({
      namespace: "member_auth:account",
      windowMs: options.windowMs,
      limit: options.accountLimit,
      store: options.store
    });
  }

  async checkIp(
    action: MemberAuthRateLimitAction,
    ipAddress: string
  ): Promise<MemberAuthRateLimitCheck> {
    return {
      dimension: "ip",
      decision: await this.ipLimiter.check(`${action}:${ipAddress}`)
    };
  }

  async checkAccount(
    action: MemberAuthRateLimitAction,
    email: string
  ): Promise<MemberAuthRateLimitCheck> {
    return {
      dimension: "account",
      decision: await this.accountLimiter.check(accountKey(action, email))
    };
  }

  /** Clears the account counter after a successful sign-in. */
  async resetAccount(action: MemberAuthRateLimitAction, email: string) {
    await this.accountLimiter.reset(accountKey(action, email));
  }
}

function accountKey(action: MemberAuthRateLimitAction, email: string) {
  return `${action}:${normalizeMemberEmail(email)}`;
}

/** Sends the headers of the check nearest its limit and refuses past it. */
export function enforceMemberAuthRateLimit(
  reply: { header(name: string, value: string): unknown },
  action: MemberAuthRateLimitAction,
  ipCheck: MemberAuthRateLimitCheck,
  accountCheck: MemberAuthRateLimitCheck | null = null
) {
  const check = accountCheck
    ? mostRestrictiveRateLimitCheck(ipCheck, accountCheck)
    : ipCheck;
  if (!check.decision.allowed) {
    refuseMemberAuthRateLimit(reply, action, check);
  }
  applyRateLimitHeaders(reply, check.decision);
}

export function refuseMemberAuthRateLimit(
  reply: { header(name: string, value: string): unknown },
  action: MemberAuthRateLimitAction,
  { decision, dimension }: MemberAuthRateLimitCheck
): never {
  applyRateLimitHeaders(reply, decision);
  throw memberAuthRateLimitExceeded({ action, dimension, ...decision });
}
