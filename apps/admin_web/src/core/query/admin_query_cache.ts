import type { AdminPermission, AdminRole } from "@mbc/api-contracts";

type AdminQueryCacheSession = {
  user: { id: string; role: AdminRole } | null;
  permissions: readonly AdminPermission[];
};

/**
 * Clears the cache when another account signs in, the account signs out, or
 * its role or permissions change. A renewed access token is the same account:
 * its mounted pages keep their queries, which clearing would detach from
 * every later refresh.
 */
export function createAdminQueryCacheGuard(
  initialSession: AdminQueryCacheSession,
  clear: () => void
) {
  let activeScope = adminQueryCacheScope(initialSession);

  return (nextSession: AdminQueryCacheSession) => {
    const nextScope = adminQueryCacheScope(nextSession);
    if (nextScope === activeScope) return;
    activeScope = nextScope;
    clear();
  };
}

function adminQueryCacheScope(session: AdminQueryCacheSession) {
  return JSON.stringify([
    session.user?.id ?? null,
    session.user?.role ?? null,
    [...new Set(session.permissions)].sort()
  ]);
}
