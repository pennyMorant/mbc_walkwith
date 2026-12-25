import {
  InfiniteQueryObserver,
  QueryClient
} from "@tanstack/vue-query";
import { describe, expect, it, mock } from "bun:test";

import { createAdminQueryCacheGuard } from "../src/core/query/admin_query_cache";

describe("admin query cache guard", () => {
  const ownerSession = {
    accessToken: "owner-token",
    user: { id: "admin-1", role: "owner" as const },
    permissions: ["dashboard:read", "users:read"] as const
  };
  const signedOut = { accessToken: null, user: null, permissions: [] };

  it("keeps cache for the same account, also under a renewed token", () => {
    const clear = mock(() => undefined);
    const updateSession = createAdminQueryCacheGuard(ownerSession, clear);

    updateSession({ ...ownerSession });
    updateSession({
      ...ownerSession,
      permissions: ["users:read", "dashboard:read", "users:read"]
    });
    const renewed = { ...ownerSession, accessToken: "renewed-token" };
    updateSession(renewed);
    expect(clear).not.toHaveBeenCalled();
  });

  it("clears cache when the account, its role or its permissions change", () => {
    const clear = mock(() => undefined);
    const updateSession = createAdminQueryCacheGuard(ownerSession, clear);

    updateSession({ ...ownerSession, permissions: ["dashboard:read"] });
    expect(clear).toHaveBeenCalledTimes(1);
    updateSession({
      ...ownerSession,
      user: { id: "admin-1", role: "viewer" },
      permissions: ["dashboard:read"]
    });
    expect(clear).toHaveBeenCalledTimes(2);
    updateSession({
      ...ownerSession,
      user: { id: "admin-2", role: "viewer" },
      permissions: ["dashboard:read"]
    });
    expect(clear).toHaveBeenCalledTimes(3);
    updateSession(signedOut);
    expect(clear).toHaveBeenCalledTimes(4);
  });

  it("a renewed token leaves a mounted list's running read and later refreshes working", async () => {
    const client = new QueryClient();
    const updateSession = createAdminQueryCacheGuard(ownerSession, () =>
      client.clear()
    );
    let stored = "Old";
    const list = new InfiniteQueryObserver(client, {
      queryKey: ["list"],
      initialPageParam: undefined as string | undefined,
      getNextPageParam: () => undefined,
      queryFn: async () => {
        await Bun.sleep(5);
        return stored;
      }
    });
    const unmount = list.subscribe(() => undefined);

    const renewed = { ...ownerSession, accessToken: "renewed-token" };
    updateSession(renewed);
    await Bun.sleep(20);
    expect(list.getCurrentResult().data?.pages).toEqual(["Old"]);

    stored = "New";
    await client.invalidateQueries({ queryKey: ["list"] });
    expect(list.getCurrentResult().data?.pages).toEqual(["New"]);

    updateSession(signedOut);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    unmount();
  });
});
