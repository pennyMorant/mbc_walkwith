import { createHmac, timingSafeEqual } from "node:crypto";

export const memberAuthCodeExpiresInSeconds = 10 * 60;
export const memberAuthCodeResendAfterSeconds = 60;
export const maxMemberAuthCodeAttempts = 5;

/**
 * How many registration codes, and how many reset codes, an email gets in the
 * window. With five guesses a code, each kind can be guessed 25 times an hour:
 * a chance of about 1 in 36,000.
 */
export const maxMemberLoginCodes = 5;
export const memberLoginCodeWindowSeconds = 60 * 60;

/**
 * Stands for the hash of a reset code nobody was sent, because no active
 * member with a password has the email or sending failed. No code matches it.
 */
export const undeliveredCodeHash = "";

export function hashMemberAuthCode(
  secret: string,
  challengeId: string,
  email: string,
  code: string
) {
  return createHmac("sha256", secret)
    .update(`${challengeId}:${email}:${code}`)
    .digest("base64url");
}

export function memberAuthCodeMatches(
  expectedHash: string,
  actualHash: string
) {
  const expected = Buffer.from(expectedHash);
  const actual = Buffer.from(actualHash);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function maskMemberEmail(email: string) {
  const [localPart = "", domain = ""] = email.split("@");
  const visiblePrefix = localPart.slice(0, 1);
  const maskedLocal = localPart.length <= 1 ? "*" : `${visiblePrefix}***`;
  return domain ? `${maskedLocal}@${domain}` : maskedLocal;
}
