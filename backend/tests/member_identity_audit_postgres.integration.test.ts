import { randomUUID } from "node:crypto";
import {
  memberCreateRequestSchema,
  type MemberFederatedAuthProvider
} from "@mbc/api-contracts";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import type { FirebaseIdentityVerifier } from "../src/modules/members/auth/firebase-identity.verifier.js";
import { MemberAuthService } from "../src/modules/members/auth/member-auth.service.js";
import { PostgresMemberAuthRepository } from "../src/modules/members/auth/postgres-member-auth.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { InMemorySettingsRepository } from "../src/modules/settings/in-memory-settings.repository.js";
import { SettingsService } from "../src/modules/settings/settings.service.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  memberExternalIdentities,
  users
} from "../src/shared/db/schema/members.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const context = { ipAddress: "127.0.0.1", userAgent: "postgres-integration" };

/**
 * A first external sign-in links the identity, creating the member when
 * there is none, in one transaction with its audit row: when the audit
 * insert fails, no identity and no new member remain, and the retry links
 * the identity once and audits it once.
 */
const identityChanges: {
  change: string;
  action: string;
  provider: MemberFederatedAuthProvider;
  existingMember: boolean;
}[] = [
  {
    change: "a first sign-in that creates the member",
    action: "member.identity.create_with_member",
    provider: "google",
    existingMember: false
  },
  {
    change: "a first sign-in that links an existing member",
    action: "member.identity.link",
    provider: "apple",
    existingMember: true
  }
];

describeIfDatabase("member identity audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(identityChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, provider, existingMember }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const members = new PostgresMemberRepository(db);
      const email = `identity-audit-${randomUUID()}@example.com`;
      const providerSubject = `${provider}-${randomUUID()}`;
      const verifier: FirebaseIdentityVerifier = {
        verifyIdToken: async () => ({
          provider,
          providerSubject,
          email,
          displayName: "Synthetic Identity Member"
        })
      };
      const service = new MemberAuthService(
        testConfig,
        new PostgresMemberAuthRepository(db, members),
        new SettingsService(new InMemorySettingsRepository(new InMemoryAuditRepository()), {
          assertPublicImageReference: async () => undefined
        }),
        { warn: () => undefined },
        undefined,
        verifier
      );
      const existing = existingMember
        ? await members.create(
            memberCreateRequestSchema.omit({ clientRequestId: true }).parse({
              email,
              displayName: "Synthetic Existing Member"
            })
          )
        : null;
      const memberIds = async () =>
        (
          await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, email))
        ).map((row) => row.id);
      const identityOwners = async () =>
        (
          await db
            .select({ userId: memberExternalIdentities.userId })
            .from(memberExternalIdentities)
            .where(
              eq(memberExternalIdentities.providerSubject, providerSubject)
            )
        ).map((row) => row.userId);
      const auditRows = async (memberId: string) =>
        db
          .select({
            action: auditLogs.action,
            resourceId: auditLogs.resourceId,
            beforeJson: auditLogs.beforeJson,
            afterJson: auditLogs.afterJson
          })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.resourceType, "member_external_identity"),
              eq(auditLogs.actorUserId, memberId)
            )
          );

      try {
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(
          service.signInWithFirebase({ idToken: "synthetic" }, context)
        ).rejects.toThrow("audit store unavailable");
        await expect(memberIds()).resolves.toEqual(
          existing ? [existing.id] : []
        );
        await expect(identityOwners()).resolves.toEqual([]);
        if (existing) {
          await expect(auditRows(existing.id)).resolves.toEqual([]);
        }

        const retried = await service.signInWithFirebase(
          { idToken: "synthetic" },
          context
        );
        if (retried.status !== "signed_in") {
          throw new Error("expected a signed-in member");
        }
        const memberId = retried.session.member.id;
        if (existing) {
          expect(memberId).toBe(existing.id);
        }
        await expect(memberIds()).resolves.toEqual([memberId]);
        await expect(identityOwners()).resolves.toEqual([memberId]);
        const expectedRows = [
          {
            action,
            resourceId: `${memberId}:${provider}`,
            beforeJson: null,
            afterJson: { provider, memberCreated: !existingMember, passwordCleared: false }
          }
        ];
        await expect(auditRows(memberId)).resolves.toEqual(expectedRows);

        // The identity is linked now: signing in again audits nothing.
        await expect(
          service.signInWithFirebase({ idToken: "synthetic" }, context)
        ).resolves.toMatchObject({ status: "signed_in" });
        await expect(auditRows(memberId)).resolves.toEqual(expectedRows);
      } finally {
        const ids = await memberIds();
        if (ids.length > 0) {
          await db
            .delete(auditLogs)
            .where(
              and(
                eq(auditLogs.resourceType, "member_external_identity"),
                inArray(auditLogs.actorUserId, ids)
              )
            );
        }
        await db.delete(users).where(eq(users.email, email));
      }
    }
  );
});
