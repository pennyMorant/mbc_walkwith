import type {
  CreateMemberLoginCodeInput,
  MemberLoginCodeRecord,
  PasswordResetChallengeResult,
  PasswordResetCodeRules
} from "./member-auth.repository.js";
import {
  passwordResetCodeWindowSeconds,
  undeliveredCodeHash
} from "./member_auth_code.js";

/**
 * What a request for a password reset code gets, from the email's codes since
 * rules.countedSince, oldest first. It never depends on whether a member has
 * the email, except that a member's first code replaces an undelivered one.
 */
export function passwordResetCodeDecision(
  codes: MemberLoginCodeRecord[],
  requested: CreateMemberLoginCodeInput,
  rules: PasswordResetCodeRules
):
  | Exclude<PasswordResetChallengeResult, { status: "created" }>
  | { status: "create" } {
  const latest = codes.at(-1);
  const current =
    latest &&
    latest.consumedAt === null &&
    latest.expiresAt > requested.createdAt &&
    latest.failedAttempts < rules.maxFailedAttempts &&
    !(
      latest.codeHash === undeliveredCodeHash &&
      requested.codeHash !== undeliveredCodeHash
    )
      ? latest
      : null;
  if (current && current.createdAt > rules.resendBefore) {
    return { status: "existing", code: current };
  }
  const oldestCounted = codes.at(-rules.maxCodes);
  if (!oldestCounted) {
    return { status: "create" };
  }
  return current
    ? { status: "existing", code: current }
    : {
        status: "limited",
        retryAt: new Date(
          oldestCounted.createdAt.getTime() +
            passwordResetCodeWindowSeconds * 1000
        )
      };
}
