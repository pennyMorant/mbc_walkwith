import {
  adminUserSchema,
  auditLogListResponseSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, testConfig } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type Context = { app: TestApp; token: string; ownerId: string; userId: string };

const temporaryPassword = "temporary-password";
const newPassword = "replacement-password";
const created = {
  email: "synthetic-admin@example.com",
  name: "Synthetic Admin",
  role: "viewer"
};

function send(
  { app, token }: Context,
  method: "POST" | "PATCH",
  path: string,
  payload: Record<string, unknown>
) {
  return app.inject({
    method,
    url: `/v1/admin${path}`,
    headers: { authorization: `Bearer ${token}` },
    payload
  });
}

function signIn({ app }: Context, email: string, password: string) {
  return app.inject({
    method: "POST",
    url: "/v1/admin/auth/login",
    payload: { email, password }
  });
}

const createUser = (context: Context) =>
  send(context, "POST", "/users", { ...created, password: temporaryPassword });

/**
 * An admin account change and its audit row commit together: a failed audit
 * undoes the change, and the retry makes it and audits it once.
 */
const changes: {
  change: string;
  action: string;
  existing: boolean;
  run: (context: Context) => ReturnType<typeof send>;
  // Whether the change is in effect.
  done: (context: Context) => Promise<boolean>;
  before: Record<string, unknown> | null;
  after: Record<string, unknown>;
}[] = [
  {
    change: "creating an account",
    action: "admin.user.create",
    existing: false,
    run: createUser,
    done: async (context) =>
      (await signIn(context, created.email, temporaryPassword)).statusCode ===
      200,
    before: null,
    after: { name: created.name, role: "viewer", status: "active" }
  },
  {
    change: "disabling an account",
    action: "admin.user.update",
    existing: true,
    run: (context) =>
      send(context, "PATCH", `/users/${context.userId}`, {
        name: "Renamed Admin",
        role: "pastor",
        status: "disabled"
      }),
    done: async (context) =>
      (await signIn(context, created.email, temporaryPassword)).statusCode ===
      401,
    before: { name: created.name, role: "viewer", status: "active" },
    after: { name: "Renamed Admin", role: "pastor", status: "disabled" }
  },
  {
    change: "resetting a password",
    action: "admin.user.reset_password",
    existing: true,
    run: (context) =>
      send(context, "POST", `/users/${context.userId}/reset-password`, {
        password: newPassword
      }),
    done: async (context) =>
      (await signIn(context, created.email, newPassword)).statusCode === 200,
    before: null,
    after: { name: created.name, role: "viewer", status: "active" }
  },
  {
    change: "changing one's own password",
    action: "admin.user.change_password",
    existing: false,
    run: (context) =>
      send(context, "POST", "/auth/change-password", {
        currentPassword: testConfig.devAdminPassword,
        newPassword
      }),
    done: async (context) =>
      (await signIn(context, testConfig.devAdminEmail, newPassword))
        .statusCode === 200,
    before: null,
    after: { role: "owner", status: "active" }
  }
];

describe("admin account audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(changes)(
    "rolls $change back with its failed audit and audits the retry once",
    async ({ action, existing, run, done, before, after }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const session = await login(app);
      const context: Context = {
        app,
        token: session.accessToken,
        ownerId: session.user.id,
        userId: ""
      };
      if (existing) {
        context.userId = expectResponseData(
          await createUser(context),
          adminUserSchema,
          "synthetic admin"
        ).id;
      }

      const write = vi
        .spyOn(InMemoryAuditRepository.prototype, "recordAll")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await run(context);
      write.mockRestore();
      expect(failed.statusCode).toBe(500);
      expect(await done(context)).toBe(false);

      expect((await run(context)).statusCode).toBe(200);
      expect(await done(context)).toBe(true);
      const rows = await auditRows(context, action);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        actorUserId: context.ownerId,
        resourceType: "admin_user",
        beforeJson: before,
        afterJson: after
      });
      const serialized = JSON.stringify(
        rows.map(({ beforeJson, afterJson }) => [beforeJson, afterJson])
      );
      expect(serialized).not.toMatch(/password|hash/i);
      expect(serialized).not.toContain(temporaryPassword);
      expect(serialized).not.toContain(newPassword);
      await harness.close();
    }
  );

  it("audits nothing for refused and unchanged accounts", async () => {
    const harness = await buildTestApp();
    const session = await login(harness.app);
    const context: Context = {
      app: harness.app,
      token: session.accessToken,
      ownerId: session.user.id,
      userId: ""
    };
    const user = expectResponseData(
      await createUser(context),
      adminUserSchema,
      "synthetic admin"
    );
    expect((await createUser(context)).statusCode).toBe(409);
    const { name, role, status } = user;
    const same = await send(context, "PATCH", `/users/${user.id}`, {
      name,
      role,
      status
    });
    expect(same.statusCode).toBe(200);
    const missing = await send(context, "PATCH", "/users/missing", { name });
    expect(missing.statusCode).toBe(404);

    expect(await auditRows(context, "admin.user.create")).toHaveLength(1);
    expect(await auditRows(context, "admin.user.update")).toHaveLength(0);
    await harness.close();
  });
});

// The rows an admin wrote; the development owner's own creation has no actor.
async function auditRows(context: Context, action: string) {
  // The changed password signed the owner out.
  const signedIn = await signIn(
    context,
    testConfig.devAdminEmail,
    action === "admin.user.change_password"
      ? newPassword
      : testConfig.devAdminPassword
  );
  const token = signedIn.json().data.accessToken as string;
  const response = await context.app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?action=${action}&limit=100`,
    headers: { authorization: `Bearer ${token}` }
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    "admin account audit"
  ).items.filter((row) => row.actorUserId !== null);
}
