import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import "./support/browser_globals";
import {
  adminRefreshFailureDisposition,
  createSingleFlightSessionRefresh,
  performAdminSessionRefresh
} from "../src/core/auth/admin_session_refresh";
import {
  adminAccessTokenStorageKey,
  clearStoredAdminSession
} from "../src/core/auth/auth_storage";

describe("admin session refresh", () => {
  test("shares one rotating refresh request across concurrent callers", async () => {
    const pending = deferred<string | null>();
    let calls = 0;
    const refresh = createSingleFlightSessionRefresh(() => {
      calls += 1;
      return pending.promise;
    });

    const first = refresh("old-access-token");
    const second = refresh("old-access-token");

    expect(first).toBe(second);
    expect(calls).toBe(1);
    pending.resolve("new-access-token");
    expect(await Promise.all([first, second])).toEqual([
      "new-access-token",
      "new-access-token"
    ]);
  });

  test("starts a new refresh after the active request settles", async () => {
    let calls = 0;
    const refresh = createSingleFlightSessionRefresh(async () => {
      calls += 1;
      return `access-token-${calls}`;
    });

    expect(await refresh(null)).toBe("access-token-1");
    expect(await refresh(null)).toBe("access-token-2");
    expect(calls).toBe(2);
  });

  test("releases a failed refresh so a later request can recover", async () => {
    let calls = 0;
    const refresh = createSingleFlightSessionRefresh(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error("temporary refresh failure");
      }
      return "recovered-access-token";
    });

    await expect(refresh(null)).rejects.toThrow("temporary refresh failure");
    expect(await refresh(null)).toBe("recovered-access-token");
    expect(calls).toBe(2);
  });
});

describe("admin session refresh failure disposition", () => {
  test("clears the session only when the refresh session is rejected", () => {
    expect(adminRefreshFailureDisposition(400)).toBe("clear_session");
    expect(adminRefreshFailureDisposition(401)).toBe("clear_session");
    expect(adminRefreshFailureDisposition(403)).toBe("clear_session");
  });

  test("keeps the session for rate limits and temporary server failures", () => {
    expect(adminRefreshFailureDisposition(429)).toBe("keep_session");
    expect(adminRefreshFailureDisposition(500)).toBe("keep_session");
    expect(adminRefreshFailureDisposition(503)).toBe("keep_session");
  });
});

// Tabs share the refresh cookie and the stored session, and the backend takes
// each refresh token once: the later tab goes on with the earlier one's
// session instead of ending it.
describe("admin session refresh across tabs", () => {
  const realFetch = globalThis.fetch;
  const realWindow = globalThis.window;
  let refreshes: number;

  beforeEach(() => {
    refreshes = 0;
    // The tab tells its own app about a renewed session.
    globalThis.window = { dispatchEvent: () => true } as unknown as Window &
      typeof globalThis;
    localStorage.setItem(adminAccessTokenStorageKey, "old-token");
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    globalThis.window = realWindow;
    clearStoredAdminSession();
  });

  function answerWith(...answers: (() => Response)[]) {
    globalThis.fetch = (async () => {
      const answer = answers[Math.min(refreshes, answers.length - 1)]!;
      refreshes += 1;
      return answer();
    }) as unknown as typeof fetch;
  }

  const superseded = () =>
    Response.json(
      { error: { code: "admin_refresh_token_superseded", retryable: true } },
      { status: 409 }
    );
  const renewed = () =>
    Response.json({
      data: {
        accessToken: "renewed-token",
        refreshToken: "refresh",
        expiresInSeconds: 900,
        user: {
          id: "admin-1",
          email: "admin@example.com",
          name: "Synthetic Admin",
          role: "owner",
          status: "active"
        },
        permissions: []
      },
      meta: {}
    });

  test("uses the session another tab already renewed", async () => {
    answerWith(renewed);
    localStorage.setItem(adminAccessTokenStorageKey, "other-tab-token");

    expect(await performAdminSessionRefresh("/v1", "old-token")).toBe(
      "other-tab-token"
    );
    expect(refreshes).toBe(0);
  });

  test("waits for the tab that refreshed first", async () => {
    answerWith(superseded);
    let waits = 0;

    const token = await performAdminSessionRefresh("/v1", "old-token", async () => {
      waits += 1;
      if (waits === 3) {
        localStorage.setItem(adminAccessTokenStorageKey, "other-tab-token");
      }
    });

    expect(token).toBe("other-tab-token");
    expect(refreshes).toBe(1);
  });

  test("refreshes itself when the other tab never stored its answer", async () => {
    answerWith(superseded, renewed);

    expect(
      await performAdminSessionRefresh("/v1", "old-token", async () => undefined)
    ).toBe("renewed-token");
    expect(refreshes).toBe(2);
  });

  test("keeps the stored session when it still cannot refresh", async () => {
    answerWith(superseded);

    await expect(
      performAdminSessionRefresh("/v1", "old-token", async () => undefined)
    ).rejects.toMatchObject({ code: "admin_refresh_token_superseded" });
    expect(localStorage.getItem(adminAccessTokenStorageKey)).toBe("old-token");
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}
