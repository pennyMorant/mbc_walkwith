import jwt, { type JwtPayload } from "jsonwebtoken";

/**
 * Checks an access token's signature and time claims. Returns `null` when the
 * token itself is unusable (malformed, wrong signature, expired, not yet
 * valid), which the caller answers with its session-invalid `401`. Any other
 * failure is rethrown: it becomes a retryable `500`, so an outage never reads
 * as "this session is over" and never signs the user out.
 */
export function verifySignedToken<T extends object>(
  token: string,
  secret: string
): (T & JwtPayload) | null {
  try {
    return jwt.verify(token, secret) as T & JwtPayload;
  } catch (error) {
    // TokenExpiredError and NotBeforeError extend JsonWebTokenError.
    if (error instanceof jwt.JsonWebTokenError) {
      return null;
    }
    throw error;
  }
}
