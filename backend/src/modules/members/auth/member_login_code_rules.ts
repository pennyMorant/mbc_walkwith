import type { RateLimitDecision } from "../../../shared/http/rate-limiter.js";
import type {
  MemberLoginCodeCap,
  MemberLoginCodeRecord,
  PasswordResetCodeRules
} from "./member-auth.repository.js";
import {
  maxMemberLoginCodes,
  memberLoginCodeWindowSeconds
} from "./member_auth_code.js";

/** The hourly cap for codes made now. */
export function memberLoginCodeCap(now: Date): MemberLoginCodeCap {
  return {
    countedSince: new Date(now.getTime() - memberLoginCodeWindowSeconds * 1000),
    maxCodes: maxMemberLoginCodes
  };
}

/**
 * When the email may have another code: null for now. Its codes of one
 * purpose since cap.countedSince count, oldest first.
 */
export function nextLoginCodeAt(
  codes: MemberLoginCodeRecord[],
  cap: MemberLoginCodeCap
): Date | null {
  const oldestCounted = codes.at(-cap.maxCodes);
  return oldestCounted
    ? new Date(
        oldestCounted.createdAt.getTime() + memberLoginCodeWindowSeconds * 1000
      )
    : null;
}

/**
 * What a request for a password reset code gets, from the email's codes since
 * rules.countedSince, oldest first. It never depends on whether a member has
 * the email or on whether an email could be sent.
 */
export function passwordResetCodeDecision(
  codes: MemberLoginCodeRecord[],
  requestedAt: Date,
  rules: PasswordResetCodeRules
):
  | { status: "existing"; code: MemberLoginCodeRecord }
  | { status: "limited"; retryAt: Date }
  | { status: "create" } {
  const latest = codes.at(-1);
  const current =
    latest &&
    latest.consumedAt === null &&
    latest.expiresAt > requestedAt &&
    latest.failedAttempts < rules.maxFailedAttempts
      ? latest
      : null;
  if (current && current.createdAt > rules.resendBefore) {
    return { status: "existing", code: current };
  }
  const retryAt = nextLoginCodeAt(codes, rules);
  if (!retryAt) {
    return { status: "create" };
  }
  return current
    ? { status: "existing", code: current }
    : { status: "limited", retryAt };
}

/** The refusal of a request for one code too many, for the 429 answer. */
export type MemberLoginCodesLimited = {
  status: "limited";
  decision: RateLimitDecision;
};

export function loginCodesLimitedUntil(
  retryAt: Date,
  now: Date
): MemberLoginCodesLimited {
  return {
    status: "limited",
    decision: {
      allowed: false,
      limit: maxMemberLoginCodes,
      remaining: 0,
      resetAt: retryAt.toISOString(),
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((retryAt.getTime() - now.getTime()) / 1000)
      )
    }
  };
}
