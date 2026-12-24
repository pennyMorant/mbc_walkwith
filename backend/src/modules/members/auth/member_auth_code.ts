import { createHmac, timingSafeEqual } from "node:crypto";

export const memberAuthCodeExpiresInSeconds = 10 * 60;
export const memberAuthCodeResendAfterSeconds = 60;
export const maxMemberAuthCodeAttempts = 5;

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
