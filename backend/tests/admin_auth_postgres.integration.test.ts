import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AdminAuthService } from "../src/modules/admin/auth/admin-auth.service.js";
import { PostgresAdminAuthRepository } from "../src/modules/admin/auth/postgres-admin-auth.repository.js";
import {
  adminUserRegisterAudit,
  adminUserRejectAudit
} from "../src/modules/admin/users/admin_user_audit.js";
import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import {
  createDbFromConnectionString,
  createManagedDb
} from "../src/shared/db/client.js";
import { adminRefreshTokens, adminUsers } from "../src/shared/db/schema/admin.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
type TestDb = ReturnType<typeof createDbFromConnectionString>;

const context = { ipAddress: null, userAgent: null };
const password = "synthetic-password";
const newPassword = "replacement-password";
const actorId = randomUUID();

function newUser(role: "owner" | "viewer" = "viewer") {
  return {
    email: `synthetic-admin-${randomUUID()}@example.com`,
    name: "Synthetic Admin",
    role,
    password
  };
}

async function fixture(db: TestDb) {
  const service = new AdminAuthService(
    testConfig,
    new PostgresAdminAuthRepository(db)
  );
  const user = await service.createUser(newUser(), actorId);
  const session = await service.login({ email: user.email, password }, context);
  return { service, user, session };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function openTokens(db: TestDb, adminUserId: string) {
  const rows = await db
    .select()
    .from(adminRefreshTokens)
    .where(eq(adminRefreshTokens.adminUserId, adminUserId));
  return rows.filter((row) => row.revokedAt === null).length;
}

/** Queues the writes, in order, behind a lock on the admins they need. */
async function whileLocked(
  db: TestDb,
  adminUserIds: string[],
  writes: (() => Promise<unknown>)[]
) {
  const started: Promise<unknown>[] = [];
  await db.transaction(async (transaction) => {
    await transaction
      .select()
      .from(adminUsers)
      .where(inArray(adminUsers.id, adminUserIds))
      .for("update");
    for (const write of writes) {
      started.push(write().catch((error: unknown) => error));
      // Long enough to hash a password and reach the lock.
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  });
  return Promise.all(started);
}

describeIfDatabase("admin accounts and sessions in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function withFixture(run: (db: TestDb, data: Fixture) => Promise<void>) {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const data = await fixture(db);
    try {
      await run(db, data);
    } finally {
      await db.delete(adminUsers).where(eq(adminUsers.id, data.user.id));
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, data.user.id));
      await close();
    }
  }

  it.each([
    {
      action: "admin.user.update",
      run: ({ service, user }: Fixture) =>
        service.updateUser(user.id, { status: "disabled" }, actorId)
    },
    {
      action: "admin.user.reset_password",
      run: ({ service, user }: Fixture) =>
        service.resetPassword(user.id, newPassword, actorId)
    },
    {
      action: "admin.user.change_password",
      run: ({ service, user }: Fixture) =>
        service.changePassword(user.id, password, newPassword)
    }
  ])(
    "rolls $action back with its failed audit and audits the retry once",
    ({ action, run }) =>
      withFixture(async (db, data) => {
        const row = async () =>
          (
            await db
              .select()
              .from(adminUsers)
              .where(eq(adminUsers.id, data.user.id))
          )[0];
        const audits = async () =>
          (
            await db
              .select()
              .from(auditLogs)
              .where(eq(auditLogs.resourceId, data.user.id))
          ).filter((audit) => audit.action === action);
        const before = await row();
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "recordAll"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));

        await expect(run(data)).rejects.toThrow("audit store unavailable");
        expect(await row()).toEqual(before);
        expect(await openTokens(db, data.user.id)).toBe(1);
        expect(await audits()).toHaveLength(0);

        await run(data);
        expect(await row()).not.toEqual(before);
        expect(await openTokens(db, data.user.id)).toBe(0);
        expect(await audits()).toHaveLength(1);
      })
  );

  it("creates no account when its audit fails, and one on the retry", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const service = new AdminAuthService(
      testConfig,
      new PostgresAdminAuthRepository(db)
    );
    const input = newUser();
    try {
      vi.spyOn(
        PostgresAuditRepository.prototype,
        "recordAll"
      ).mockRejectedValueOnce(new Error("audit store unavailable"));
      await expect(service.createUser(input, actorId)).rejects.toThrow(
        "audit store unavailable"
      );
      // Two copies of the retry at once: one account, one clear conflict.
      const results = await Promise.allSettled([
        service.createUser(input, actorId),
        service.createUser(input, actorId)
      ]);
      const refused = results.filter((result) => result.status === "rejected");
      expect(refused).toHaveLength(1);
      expect(refused[0]!.reason).toMatchObject({
        code: "admin_user_email_conflict"
      });
      const [user] = await db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.email, input.email));
      const audits = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.resourceId, user!.id));
      expect(audits).toMatchObject([
        { action: "admin.user.create", actorUserId: actorId }
      ]);
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, user!.id));
    } finally {
      await db.delete(adminUsers).where(eq(adminUsers.email, input.email));
      await close();
    }
  });

  it("renews once when one refresh token is used twice at once", () =>
    withFixture(async (db, { service, user, session }) => {
      const refresh = () => service.refresh(session.refreshToken, context);
      const [first, second] = await whileLocked(db, [user.id], [
        refresh,
        refresh
      ]);

      expect(first).toMatchObject({ user: { id: user.id } });
      expect(second).toMatchObject({ code: "admin_refresh_token_superseded" });
      expect(await openTokens(db, user.id)).toBe(1);
    }));

  it("leaves no session open when a refresh or sign-in meets a password reset", () =>
    withFixture(async (db, { service, user, session }) => {
      const reset = () => service.resetPassword(user.id, newPassword, actorId);
      const refresh = () => service.refresh(session.refreshToken, context);
      const signIn = () => service.login({ email: user.email, password }, context);

      const [, , refused] = await whileLocked(db, [user.id], [
        refresh,
        reset,
        signIn
      ]);
      // The sign-in verified the old password before the reset committed.
      expect(refused).toMatchObject({ code: "admin_credentials_invalid" });
      expect(await openTokens(db, user.id)).toBe(0);
    }));

  it("refuses a refresh that waited for the account to be disabled", () =>
    withFixture(async (db, { service, user, session }) => {
      const [, refused] = await whileLocked(db, [user.id], [
        () => service.updateUser(user.id, { status: "disabled" }, actorId),
        () => service.refresh(session.refreshToken, context)
      ]);

      expect(refused).toMatchObject({ statusCode: 401 });
      expect(await openTokens(db, user.id)).toBe(0);
    }));

  it("keeps one of two owners who remove each other at once", async () => {
    // Its own admin tables: other tests' owners would count as well.
    const schemaName = `admin_owners_${randomUUID().replaceAll("-", "")}`;
    const setup = createManagedDb(testDatabaseUrl!);
    await setup.db.execute(sql.raw(`create schema ${schemaName}`));
    for (const table of ["admin_users", "admin_refresh_tokens", "audit_logs"]) {
      await setup.db.execute(
        sql.raw(
          `create table ${schemaName}.${table} (like public.${table} including all)`
        )
      );
    }
    const url = new URL(testDatabaseUrl!);
    url.searchParams.set("options", `-c search_path=${schemaName}`);
    const { db, close } = createManagedDb(url.toString());
    try {
      const service = new AdminAuthService(
        testConfig,
        new PostgresAdminAuthRepository(db)
      );
      const first = await service.createUser(newUser("owner"), null);
      const second = await service.createUser(newUser("owner"), null);
      const results = await whileLocked(db, [first.id, second.id], [
        () => service.updateUser(first.id, { role: "viewer" }, second.id),
        () => service.updateUser(second.id, { status: "disabled" }, first.id)
      ]);

      expect(results[0]).toMatchObject({ id: first.id, role: "viewer" });
      expect(results[1]).toMatchObject({ code: "admin_last_active_owner" });
      const owners = (await service.listUsers()).filter(
        (user) => user.role === "owner" && user.status === "active"
      );
      expect(owners.map((user) => user.id)).toEqual([second.id]);
    } finally {
      await close();
      await setup.db.execute(sql.raw(`drop schema ${schemaName} cascade`));
      await setup.close();
    }
  });

  it("either approves or rejects an account that waits, never both", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const repository = new PostgresAdminAuthRepository(db);
    const service = new AdminAuthService(testConfig, repository);
    const register = async () =>
      (await repository.createUser(
        { ...newUser(), status: "pending", passwordHash: "synthetic-hash" },
        adminUserRegisterAudit
      ))!;
    const approve = (id: string) =>
      service.updateUser(id, { status: "active" }, actorId);
    const reject = (id: string) =>
      repository.deletePendingUser(id, (user) =>
        adminUserRejectAudit(actorId, user)
      );
    const kept = await register();
    const gone = await register();
    try {
      // The program before this one reads only the status.
      const [stored] = await db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.id, kept.id));
      expect(stored!.status).toBe("disabled");
      expect(await repository.findUserById(kept.id)).toMatchObject({
        status: "pending"
      });
      await service.updateUser(kept.id, { role: "pastor" }, actorId);
      expect(await repository.findUserById(kept.id)).toMatchObject({
        role: "pastor",
        status: "pending"
      });
      expect(
        await whileLocked(db, [kept.id], [
          () => approve(kept.id),
          () => reject(kept.id)
        ])
      ).toMatchObject([{ status: "active" }, "not_pending"]);
      expect(
        await whileLocked(db, [gone.id], [
          () => reject(gone.id),
          () => approve(gone.id)
        ])
      ).toEqual(["deleted", null]);
      expect(await repository.findUserById(gone.id)).toBeNull();
      // Disabled later, it does not wait for approval again.
      expect(
        await service.updateUser(kept.id, { status: "disabled" }, actorId)
      ).toMatchObject({ status: "disabled" });
    } finally {
      await db.delete(adminUsers).where(inArray(adminUsers.id, [kept.id, gone.id]));
      await db
        .delete(auditLogs)
        .where(inArray(auditLogs.resourceId, [kept.id, gone.id]));
      await close();
    }
  });
});
