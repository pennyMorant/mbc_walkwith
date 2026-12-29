import jwt, { type JwtPayload } from "jsonwebtoken";

/**
 * Checks an access token's signature and time claims. Returns `null` when the
 * token itself is unusable (malformed, wrong signature, expired, not yet
 * valid), which the caller answers with its session-invalid `401`.
 *
 * `jwt.verify` reads nothing but the token and the secret, so whatever it
 * throws is about the token: a `JsonWebTokenError`, or a plain `SyntaxError`
 * when a token that declares `typ: JWT` carries a payload that is not JSON.
 * The session store is read by the caller, outside this check, so a store
 * outage still becomes a retryable `500` and never signs the user out.
 */
export function verifySignedToken<T extends object>(
  token: string,
  secret: string
): (T & JwtPayload) | null {
  try {
    return jwt.verify(token, secret) as T & JwtPayload;
  } catch {
    return null;
  }
}
