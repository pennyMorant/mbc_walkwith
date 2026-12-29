import {
  auditLogListResponseSchema,
  memberListResponseSchema,
  memberProfileSchema,
  type AuditLog
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type InjectResponse = Awaited<ReturnType<TestApp["inject"]>>;

type ChangeContext = {
  app: TestApp;
  adminToken: string;
  adminId: string;
  memberToken: string;
  memberId: string;
};

type AuditedChange = {
  change: string;
  action: string;
  send: (context: ChangeContext) => Promise<InjectResponse>;
  state: (context: ChangeContext) => Promise<unknown>;
  before: unknown;
  after: unknown;
  // The audit row the retry writes: who made the change and what it
  // records of the member, contact details only as present or not.
  row: (context: ChangeContext) => Partial<AuditLog>;
};

const createdEmail = "audit-created-member@example.com";
const createRequestId = randomUUID();
const syntheticPhone = "+1 555 0177";
const syntheticAddress = "Synthetic audit address";

/**
 * A member change and its audit row commit in one transaction. When the
 * audit write fails, the change rolls back too: the request answers a
 * retryable 500, and the retry makes the change once and audits it once.
 */
const auditedChanges: AuditedChange[] = [
  {
    change: "admin-create",
    action: "member.create",
    send: ({ app, adminToken }) =>
      app.inject({
        method: "POST",
        url: "/v1/admin/members",
        headers: authorization(adminToken),
        payload: {
          // One submission: the retry after the failed audit sends it again.
          clientRequestId: createRequestId,
          email: createdEmail,
          displayName: "Audit Created Member",
          phone: syntheticPhone,
          address: syntheticAddress
        }
      }),
    state: async ({ app, adminToken }) =>
      expectResponseData(
        await app.inject({
          method: "GET",
          url: `/v1/admin/members?query=${encodeURIComponent(createdEmail)}`,
          headers: authorization(adminToken)
        }),
        memberListResponseSchema,
        "audited member list"
      ).items.map((member) => member.email),
    before: [],
    after: [createdEmail],
    row: ({ adminId }) => ({
      actorUserId: adminId,
      beforeJson: null,
      afterJson: {
        id: expect.any(String),
        status: "active",
        roles: ["member"],
        appLocale: "en",
        fellowshipGroupId: null,
        hasPhone: true,
        hasEmail: true
      }
    })
  },
  {
    change: "admin-status-update",
    action: "member.update",
    send: ({ app, adminToken, memberId }) =>
      app.inject({
        method: "PATCH",
        url: `/v1/admin/members/${memberId}`,
        headers: authorization(adminToken),
        payload: { status: "inactive", phone: syntheticPhone }
      }),
    state: memberState,
    before: { status: "active", phone: null, address: null },
    after: { status: "inactive", phone: syntheticPhone, address: null },
    row: ({ adminId, memberId }) => ({
      actorUserId: adminId,
      resourceId: memberId,
      beforeJson: adminSnapshot(memberId, "active", false),
      afterJson: adminSnapshot(memberId, "inactive", true)
    })
  },
  {
    change: "self-update",
    action: "member.profile.self_update",
    send: ({ app, memberToken }) =>
      app.inject({
        method: "PATCH",
        url: "/v1/member/profile",
        headers: authorization(memberToken),
        payload: { address: syntheticAddress }
      }),
    state: memberState,
    before: { status: "active", phone: null, address: null },
    after: { status: "active", phone: null, address: syntheticAddress },
    row: ({ memberId }) => ({
      actorUserId: memberId,
      resourceId: memberId,
      beforeJson: selfSnapshot(memberId, false),
      afterJson: selfSnapshot(memberId, true)
    })
  }
];

describe("member audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $change back with its failed audit and audits the retry once",
    async (audited) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const admin = await login(app);
      const member = await loginMember(app, {
        email: `${audited.change}-audit-failure@example.com`,
        displayName: "Audit Failure Member"
      });
      const context: ChangeContext = {
        app,
        adminToken: admin.accessToken,
        adminId: admin.user.id,
        memberToken: member.accessToken,
        memberId: member.memberId
      };

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await audited.send(context);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await audited.state(context)).toEqual(audited.before);
      expect(await auditRows(context, audited.action)).toEqual([]);

      const retried = await audited.send(context);
      expect(retried.statusCode).toBe(200);
      expect(await audited.state(context)).toEqual(audited.after);
      const rows = await auditRows(context, audited.action);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject(audited.row(context));
      const serialized = JSON.stringify(rows);
      expect(serialized).not.toContain(syntheticPhone);
      expect(serialized).not.toContain(syntheticAddress);

      await harness.close();
    }
  );
});

async function memberState({ app, adminToken, memberId }: ChangeContext) {
  const member = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/members/${memberId}`,
      headers: authorization(adminToken)
    }),
    memberProfileSchema,
    "audited member"
  );
  return {
    status: member.status,
    phone: member.phone,
    address: member.address
  };
}

function adminSnapshot(id: string, status: string, hasPhone: boolean) {
  return {
    id,
    status,
    roles: ["member"],
    appLocale: "en",
    fellowshipGroupId: null,
    hasPhone,
    hasEmail: true
  };
}

function selfSnapshot(id: string, hasAddress: boolean) {
  return {
    id,
    status: "active",
    roles: ["member"],
    appLocale: "en",
    fellowshipGroupId: null,
    hasPhone: false,
    hasAddress,
    hasEmergencyContact: false,
    hasFaithStartYear: false,
    hasBaptizedYear: false,
    hasJoinedChurchAt: false
  };
}

async function auditRows({ app, adminToken }: ChangeContext, action: string) {
  const response = await app.inject({
    method: "GET",
    url: "/v1/admin/audit-logs?resourceType=member&limit=50",
    headers: authorization(adminToken)
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    "member audit"
  ).items.filter((row) => row.action === action);
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
