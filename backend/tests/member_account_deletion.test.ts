import { randomUUID } from "node:crypto";
import { eq, getTableName, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { memberRows } from "../src/modules/members/auth/postgres_member_account_deletion.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  annualStatements,
  givingTransactions
} from "../src/shared/db/schema/giving.js";
import {
  memberExternalIdentities,
  memberProfiles,
  memberSessions,
  users
} from "../src/shared/db/schema/members.js";
import {
  memberDeviceTokens,
  memberNotificationItems,
  notificationMessages
} from "../src/shared/db/schema/notifications.js";
import { prayerRequests } from "../src/shared/db/schema/prayer.js";
import { newClientRequestColumns } from "./client_request_test_helpers.js";
import {
  authTestDevice as device,
  memberAuthModes,
  testDatabaseUrl,
  type MemberAuthSetup
} from "./member_auth_test_harness.js";
import { buildTestApp } from "./route_test_harness.js";

describe.each(memberAuthModes)("member account deletion %s", (_, create) => {
  let setup: MemberAuthSetup;
  let email: string;

  beforeEach(() => {
    setup = create();
    email = `account-deletion-${randomUUID()}@example.com`;
  });
  afterEach(() => setup.close());

  async function signUp() {
    const result = await setup.service.signInWithFirebase(
      { idToken: email },
      device
    );
    if (result.status !== "signed_in") {
      throw new Error("expected a session");
    }
    return result.session;
  }

  async function request(address = email) {
    const result = await setup.service.accountDeletion.request({
      email: address
    });
    if (result.status !== "accepted") {
      throw new Error("expected a challenge");
    }
    return result.response;
  }

  it("ends the sessions, and the same sign-in then makes a new account", async () => {
    const session = await signUp();
    await setup.service.accountDeletion.deleteOwn(session.member.id);

    await expect(setup.members.getById(session.member.id)).resolves.toBeNull();
    await expect(
      setup.service.verifyAccessToken(session.accessToken)
    ).rejects.toMatchObject({ statusCode: 401 });
    const again = await signUp();
    expect(again.member.id).not.toBe(session.member.id);
    await setup.service.accountDeletion.deleteOwn(again.member.id);
  });

  it("takes the emailed code, once, and never a password reset's", async () => {
    const { member } = await signUp();
    const { challengeId } = await request();
    const { code } = setup.mails.at(-1)!;
    const wrong = code === "123456" ? "123457" : "123456";
    const invalid = { code: "member_login_code_invalid" };

    await expect(
      setup.service.accountDeletion.confirm({ challengeId, code: wrong })
    ).rejects.toMatchObject(invalid);
    await expect(
      setup.service.confirmPasswordReset({
        challengeId,
        code,
        password: "NewPass123!"
      })
    ).rejects.toMatchObject(invalid);
    await expect(setup.members.getById(member.id)).resolves.not.toBeNull();

    await setup.service.accountDeletion.confirm({ challengeId, code });
    await expect(setup.members.getById(member.id)).resolves.toBeNull();
    await expect(
      setup.service.accountDeletion.confirm({ challengeId, code })
    ).rejects.toMatchObject(invalid);
  });

  it("refuses the code of a member blocked since it was sent", async () => {
    const { member } = await signUp();
    const { challengeId } = await request();
    const { code } = setup.mails.at(-1)!;
    await setup.members.update(member.id, { status: "blocked" });
    await expect(
      setup.service.accountDeletion.confirm({ challengeId, code })
    ).rejects.toMatchObject({ code: "member_login_code_invalid" });
    await expect(setup.members.getById(member.id)).resolves.not.toBeNull();
    await setup.service.accountDeletion.deleteOwn(member.id);
  });

  it("answers the same for an email without an account and sends nothing", async () => {
    const known = await signUp();
    const answer = await request();
    const sent = setup.mails.length;
    const unknown = await request(`nobody-${randomUUID()}@example.com`);
    expect(setup.mails).toHaveLength(sent);
    expect(Object.keys(unknown).filter((key) => key !== "devCode")).toEqual(
      Object.keys(answer).filter((key) => key !== "devCode")
    );
    await setup.members.update(known.member.id, { status: "blocked" });
    await request();
    expect(setup.mails).toHaveLength(sent);
  });
});

describe("member account deletion routes", () => {
  it("needs a signed-in member, or the code", async () => {
    const { app, close } = await buildTestApp();
    try {
      const own = await app.inject({
        method: "DELETE",
        url: "/v1/member/account"
      });
      expect(own.statusCode).toBe(401);
      const asked = await app.inject({
        method: "POST",
        url: "/v1/public/account-deletion/request",
        payload: { email: "nobody@example.com" }
      });
      expect(asked.statusCode).toBe(200);
      const confirmed = await app.inject({
        method: "POST",
        url: "/v1/public/account-deletion/confirm",
        payload: { challengeId: asked.json().data.challengeId, code: "123456" }
      });
      expect(confirmed.statusCode).toBe(401);
    } finally {
      await close();
    }
  });
});

/**
 * Member ids that stay: gifts and statements for the church's books, the
 * audit log, a guest installation's own id, and the ids a sent push went to.
 */
const keptColumns = [
  "annual_statements.user_id",
  "audit_logs.actor_user_id",
  "bible_verse_notes.external_user_id",
  "giving_transactions.user_id",
  "newcomer_profiles.external_user_id",
  "notification_delivery_tasks.recipient_user_ids"
];

describe.runIf(testDatabaseUrl)("what an account deletion removes", () => {
  it("covers every column that names a member", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    try {
      const { rows } = await db.execute<{ name: string }>(sql`
        select c.table_name || '.' || c.column_name as name
        from information_schema.columns c
        where c.table_schema = 'public' and c.column_name ~ 'user_ids?$'
          and not exists (
            select 1 from information_schema.key_column_usage k
            join information_schema.table_constraints t
              using (constraint_schema, constraint_name)
            where t.constraint_type = 'FOREIGN KEY'
              and k.table_name = c.table_name
              and k.column_name = c.column_name
          )
      `);
      expect(rows.map((row) => row.name).sort()).toEqual(
        [
          ...keptColumns,
          ...memberRows.map(
            ([table, column]) => `${getTableName(table)}.${column.name}`
          )
        ].sort()
      );
    } finally {
      await close();
    }
  });

  it("removes what is theirs and keeps their gifts", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const [, create] = memberAuthModes.at(-1)!;
    const setup = create();
    const email = `account-rows-${randomUUID()}@example.com`;
    const signUp = async (idToken: string) => {
      const result = await setup.service.signInWithFirebase(
        { idToken },
        device
      );
      if (result.status !== "signed_in") {
        throw new Error("expected a session");
      }
      return result.session.member.id;
    };
    const userId = await signUp(email);
    const otherId = await signUp(`other-${email}`);
    const messageOf = async (...recipients: string[]) => {
      const text = { type: "synthetic", title: "Title", body: "Body" };
      const [message] = await db
        .insert(notificationMessages)
        .values({
          ...text,
          audience: "member_specific",
          dedupeKey: randomUUID()
        })
        .returning({ id: notificationMessages.id });
      await db.insert(memberNotificationItems).values(
        recipients.map((recipient) => ({
          ...text,
          messageId: message!.id,
          userId: recipient
        }))
      );
      return message!.id;
    };
    const own = await messageOf(userId);
    const shared = await messageOf(userId, otherId);
    try {
      await db.insert(memberDeviceTokens).values({
        userId,
        installationId: randomUUID(),
        platform: "ios",
        pushToken: randomUUID()
      });
      await db.insert(prayerRequests).values({
        ...newClientRequestColumns(),
        authorUserId: userId,
        title: "Synthetic prayer",
        body: "Synthetic body"
      });
      const gift = {
        donorName: "Synthetic Donor",
        donorEmail: email,
        provider: "synthetic",
        amountCents: 5000,
        category: "general",
        status: "succeeded" as const,
        givenAt: new Date("2095-06-01T12:00:00.000Z")
      };
      // Given on the website, known as theirs by the email alone.
      const [given] = await db
        .insert(givingTransactions)
        .values(gift)
        .returning({ id: givingTransactions.id });
      await db.insert(annualStatements).values({
        userId,
        donorName: "Synthetic Donor",
        taxYear: 2095,
        totalAmountCents: 5000
      });

      await setup.service.accountDeletion.deleteOwn(userId);

      for (const [table, column] of [
        [users, users.id],
        [memberProfiles, memberProfiles.userId],
        [memberExternalIdentities, memberExternalIdentities.userId],
        [memberSessions, memberSessions.userId],
        [memberDeviceTokens, memberDeviceTokens.userId],
        [memberNotificationItems, memberNotificationItems.userId],
        ...memberRows
      ] as typeof memberRows) {
        expect(
          await db.$count(table, eq(column, userId)),
          getTableName(table)
        ).toBe(0);
      }
      const messages = (id: string) =>
        db.$count(notificationMessages, eq(notificationMessages.id, id));
      expect([await messages(own), await messages(shared)]).toEqual([0, 1]);
      await expect(
        db
          .select()
          .from(givingTransactions)
          .where(eq(givingTransactions.id, given!.id))
      ).resolves.toMatchObject([{ userId, donorEmail: email }]);
      expect(
        await db.$count(annualStatements, eq(annualStatements.userId, userId))
      ).toBe(1);
      const audit = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.resourceId, userId));
      expect(audit.at(-1)).toMatchObject({
        action: "member.account.delete",
        afterJson: { requestedOn: "app" }
      });
      expect(JSON.stringify(audit)).not.toContain(email);
    } finally {
      await db.delete(notificationMessages).where(eq(notificationMessages.id, shared));
      await db.delete(givingTransactions).where(eq(givingTransactions.donorEmail, email));
      await db.delete(annualStatements).where(eq(annualStatements.userId, userId));
      await db.delete(users).where(eq(users.id, otherId));
      await setup.close();
      await close();
    }
  });
});
