import type {
  AdminUserRecord,
  RefreshTokenRecord
} from "./admin-auth.repository.js";

/** Why a refresh token was revoked when a refresh replaced it. */
export const refreshTokenRotatedReason = "refresh_token_rotated";

/**
 * How long after a refresh the replaced token is a late copy of the same
 * refresh rather than a stolen token. Two tabs share one refresh cookie, so
 * both can send it before either has the answer.
 */
export const supersededRefreshWindowMs = 10_000;

export type RefreshDecision =
  | { status: "rotate"; user: AdminUserRecord; token: RefreshTokenRecord }
  | { status: "not_found" }
  /** Replaced moments ago: refused, but the session goes on. */
  | { status: "superseded" }
  /** Revoked or replaced earlier: the whole session is revoked. */
  | { status: "reused"; token: RefreshTokenRecord }
  | { status: "expired"; token: RefreshTokenRecord }
  | { status: "user_inactive"; token: RefreshTokenRecord };

/**
 * What a refresh token may still do. The repositories ask with the admin and
 * the token read under their locks, so each token is replaced at most once.
 */
export function decideRefresh(
  token: RefreshTokenRecord | null,
  user: AdminUserRecord | null,
  now: Date
): RefreshDecision {
  if (!token) {
    return { status: "not_found" };
  }
  if (token.revokedAt !== null) {
    return token.revokedReason === refreshTokenRotatedReason &&
      now.getTime() - token.revokedAt.getTime() <= supersededRefreshWindowMs
      ? { status: "superseded" }
      : { status: "reused", token };
  }
  if (token.expiresAt.getTime() <= now.getTime()) {
    return { status: "expired", token };
  }
  if (!user || user.status !== "active") {
    return { status: "user_inactive", token };
  }
  return { status: "rotate", user, token };
}

type OwnerFields = Pick<AdminUserRecord, "role" | "status">;

export function isActiveOwner(user: OwnerFields): boolean {
  return user.role === "owner" && user.status === "active";
}

/**
 * Whether a change can take an owner away, by role or by disabling. Only
 * owners manage admin accounts, so without one nobody could undo it.
 */
export function mayRemoveOwner(change: {
  role?: AdminUserRecord["role"] | undefined;
  status?: AdminUserRecord["status"] | undefined;
}): boolean {
  return (
    change.status === "disabled" ||
    (change.role !== undefined && change.role !== "owner")
  );
}
