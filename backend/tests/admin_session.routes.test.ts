import {
  adminLoginResponseSchema,
  adminRefreshTokenResponseSchema,
  adminUserSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, testConfig } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

function refresh(app: TestApp, refreshToken: string) {
  return app.inject({
    method: "POST",
    url: "/v1/admin/auth/refresh",
    payload: { refreshToken }
  });
}

function me(app: TestApp, accessToken: string) {
  return app.inject({
    method: "GET",
    url: "/v1/admin/auth/me",
    headers: { authorization: `Bearer ${accessToken}` }
  });
}

/**
 * Each refresh token renews its session once. A copy sent within seconds of
 * that is another tab of the same browser: it is refused and the session
 * goes on. Later it is a stolen token: the whole session is revoked.
 */
describe("admin sessions", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renews once when two tabs refresh at the same time", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const session = await login(app);

    const answers = await Promise.all([
      refresh(app, session.refreshToken),
      refresh(app, session.refreshToken)
    ]);

    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([
      200, 409
    ]);
    const renewed = expectResponseData(
      answers.find((answer) => answer.statusCode === 200)!,
      adminRefreshTokenResponseSchema,
      "renewed session"
    );
    expect((await refresh(app, renewed.refreshToken)).statusCode).toBe(200);
    await harness.close();
  });

  it("revokes the whole session when a replaced token returns later", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const harness = await buildTestApp();
    const { app } = harness;
    const session = await login(app);
    const renewed = expectResponseData(
      await refresh(app, session.refreshToken),
      adminRefreshTokenResponseSchema,
      "renewed session"
    );

    vi.setSystemTime(Date.now() + 10_001);
    const reused = await refresh(app, session.refreshToken);
    expect(reused.statusCode).toBe(401);
    expect(reused.json().error).toMatchObject({
      code: "admin_refresh_token_invalid",
      evidence: { reason: "revoked" }
    });
    expect((await refresh(app, renewed.refreshToken)).statusCode).toBe(401);
    await harness.close();
  });

  it("signs the session out also with a token a refresh just replaced", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const session = await login(app);
    const renewed = expectResponseData(
      await refresh(app, session.refreshToken),
      adminRefreshTokenResponseSchema,
      "renewed session"
    );

    await app.inject({
      method: "POST",
      url: "/v1/admin/auth/logout",
      payload: { refreshToken: session.refreshToken }
    });

    expect((await refresh(app, renewed.refreshToken)).statusCode).toBe(401);
    await harness.close();
  });

  it("ends access tokens at once when the password changes", async () => {
    // The clock stands still, so the new sign-in and the old one fall in
    // the same second as the change.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
    const harness = await buildTestApp();
    const { app } = harness;
    const before = await login(app);

    vi.setSystemTime(Date.now() + 1);
    const changed = await app.inject({
      method: "POST",
      url: "/v1/admin/auth/change-password",
      headers: { authorization: `Bearer ${before.accessToken}` },
      payload: {
        currentPassword: testConfig.devAdminPassword,
        newPassword: "changed-password"
      }
    });
    expect(changed.statusCode).toBe(200);

    const refused = await me(app, before.accessToken);
    expect(refused.statusCode).toBe(401);
    expect(refused.json().error).toMatchObject({
      code: "admin_session_invalid",
      evidence: { reason: "session_ended" }
    });
    expect((await refresh(app, before.refreshToken)).statusCode).toBe(401);

    const after = expectResponseData(
      await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: testConfig.devAdminEmail,
          password: "changed-password"
        }
      }),
      adminLoginResponseSchema,
      "sign-in with the new password"
    );
    expect((await me(app, after.accessToken)).statusCode).toBe(200);
    await harness.close();
  });

  it("does not bring access tokens back when an account is enabled again", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const owner = await login(app);
    const headers = { authorization: `Bearer ${owner.accessToken}` };
    const credentials = {
      email: "disabled-admin@example.com",
      password: "synthetic-password"
    };
    const created = await app.inject({
      method: "POST",
      url: "/v1/admin/users",
      headers,
      payload: { ...credentials, name: "Synthetic Admin", role: "admin" }
    });
    expect(created.statusCode).toBe(200);
    const signIn = async () =>
      (
        await app.inject({
          method: "POST",
          url: "/v1/admin/auth/login",
          payload: credentials
        })
      ).json().data.accessToken as string;
    const before = await signIn();
    expect((await me(app, before)).statusCode).toBe(200);

    for (const status of ["disabled", "active"]) {
      const updated = await app.inject({
        method: "PATCH",
        url: `/v1/admin/users/${created.json().data.id}`,
        headers,
        payload: { status }
      });
      expect(updated.statusCode).toBe(200);
    }

    expect((await me(app, before)).statusCode).toBe(401);
    expect((await me(app, await signIn())).statusCode).toBe(200);
    await harness.close();
  });

  it.each([{ role: "admin" }, { status: "disabled" }])(
    "refuses to take away the last active owner with %o",
    async (change) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken, user } = await login(app);
      const headers = { authorization: `Bearer ${accessToken}` };
      const update = () =>
        app.inject({
          method: "PATCH",
          url: `/v1/admin/users/${user.id}`,
          headers,
          payload: change
        });

      const refused = await update();
      expect(refused.statusCode).toBe(409);
      expect(refused.json().error).toMatchObject({
        code: "admin_last_active_owner",
        category: "state_conflict",
        retryable: false
      });
      expect((await me(app, accessToken)).statusCode).toBe(200);

      // With a second owner the same change goes through.
      await app.inject({
        method: "POST",
        url: "/v1/admin/users",
        headers,
        payload: {
          email: "second-owner@example.com",
          name: "Second Owner",
          role: "owner",
          password: "password123"
        }
      });
      const saved = await update();
      expect(saved.statusCode).toBe(200);
      expect(
        expectResponseData(saved, adminUserSchema, "former owner")
      ).toMatchObject(change);
      await harness.close();
    }
  );
});
