import {
  auditLogListResponseSchema,
  careFollowUpListResponseSchema,
  careRequestAdminListResponseSchema,
  careRequestSummarySchema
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
  memberToken: string;
};

type CareState = {
  requests: { status: string; version: number }[];
  followUps: number;
};

type AuditedChange = {
  change: string;
  // The audit write that fails: the first, or the second row of a
  // follow-up that also advances its request.
  failingWrite: number;
  // The actions the retry audits, each once.
  actions: string[];
  // An action a change that did not happen must not have audited.
  absent: string[];
  prepare: (context: ChangeContext) => Promise<string | null>;
  send: (
    context: ChangeContext,
    careRequestId: string | null
  ) => Promise<InjectResponse>;
  before: CareState;
  after: CareState;
};

const bodyText = "Synthetic care body that stays out of audit rows.";
const internalNote = "Synthetic internal note that stays out of audit rows.";
const followUpNote = "Synthetic follow-up note that stays out of audit rows.";
// One submission per care request: the retry after the failed audit sends
// it again. Each change has its own care request, which scopes the id.
const followUpRequestId = randomUUID();

const submitted = { status: "submitted", version: 1 };

/**
 * A care change and its audit rows commit in one transaction. When an
 * audit write fails, the change and all its rows roll back: the request
 * answers a retryable 500, and the retry makes the change once and audits
 * it once.
 */
const auditedChanges: AuditedChange[] = [
  {
    change: "member-submit",
    failingWrite: 1,
    actions: ["care.request.submit"],
    absent: [],
    prepare: async () => null,
    send: (context) => submitCareRequest(context, retriedSubmissionId),
    before: { requests: [], followUps: 0 },
    after: { requests: [submitted], followUps: 0 }
  },
  {
    change: "admin-update",
    failingWrite: 1,
    actions: ["care.request.update"],
    absent: [],
    prepare: submittedCareRequestId,
    send: ({ app, adminToken }, careRequestId) =>
      app.inject({
        method: "PATCH",
        url: `/v1/admin/care-requests/${careRequestId}`,
        headers: authorization(adminToken),
        payload: { status: "assigned", internalNote }
      }),
    before: { requests: [submitted], followUps: 0 },
    after: { requests: [{ status: "assigned", version: 2 }], followUps: 0 }
  },
  {
    change: "planned-follow-up",
    failingWrite: 1,
    actions: ["care.follow_up.create"],
    absent: ["care.request.follow_up_advance"],
    prepare: submittedCareRequestId,
    send: (context, careRequestId) =>
      createFollowUp(context, careRequestId!, {
        note: followUpNote,
        status: "planned",
        plannedAt: "2026-12-30T18:00:00.000Z"
      }),
    before: { requests: [submitted], followUps: 0 },
    after: { requests: [submitted], followUps: 1 }
  },
  {
    change: "completed-follow-up",
    failingWrite: 1,
    actions: ["care.follow_up.create", "care.request.follow_up_advance"],
    absent: [],
    prepare: submittedCareRequestId,
    send: (context, careRequestId) =>
      createFollowUp(context, careRequestId!, {
        note: followUpNote,
        status: "completed"
      }),
    before: { requests: [submitted], followUps: 0 },
    after: { requests: [{ status: "in_progress", version: 2 }], followUps: 1 }
  },
  {
    change: "completed-follow-up-advance-row",
    failingWrite: 2,
    actions: ["care.follow_up.create", "care.request.follow_up_advance"],
    absent: [],
    prepare: submittedCareRequestId,
    send: (context, careRequestId) =>
      createFollowUp(context, careRequestId!, {
        note: followUpNote,
        status: "completed"
      }),
    before: { requests: [submitted], followUps: 0 },
    after: { requests: [{ status: "in_progress", version: 2 }], followUps: 1 }
  }
];

describe("care audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $change back with its failed audit and audits the retry once",
    async (audited) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken: adminToken } = await login(app);
      const member = await loginMember(app, {
        email: `${audited.change}-audit-failure@example.com`,
        displayName: "Care Audit Failure Member"
      });
      const context: ChangeContext = {
        app,
        adminToken,
        memberToken: member.accessToken
      };
      const careRequestId = await audited.prepare(context);
      const actionsBefore = await auditActions(context);

      const record = InMemoryAuditRepository.prototype.record;
      let writes = 0;
      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockImplementation(async function (
          this: InMemoryAuditRepository,
          input
        ) {
          writes += 1;
          if (writes === audited.failingWrite) {
            throw new Error("audit store unavailable");
          }
          return record.call(this, input);
        });
      const failed = await audited.send(context, careRequestId);
      auditWrite.mockRestore();
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      expect(await careState(context, careRequestId)).toEqual(audited.before);
      expect(await auditActions(context)).toEqual(actionsBefore);

      const retried = await audited.send(context, careRequestId);
      expect(retried.statusCode).toBe(200);
      const id =
        careRequestId ??
        expectResponseData(retried, careRequestSummarySchema, "care request")
          .id;
      expect(await careState(context, id)).toEqual(audited.after);
      const actions = await auditActions(context);
      for (const action of audited.actions) {
        expect(actions.filter((item) => item === action)).toHaveLength(
          actionsBefore.filter((item) => item === action).length + 1
        );
      }
      for (const action of audited.absent) {
        expect(actions).not.toContain(action);
      }
      const serialized = JSON.stringify(await auditRowsFor(context));
      expect(serialized).not.toContain(bodyText);
      expect(serialized).not.toContain(internalNote);
      expect(serialized).not.toContain(followUpNote);

      await harness.close();
    }
  );
});

// The retry of a failed request sends its submission again, with its id.
const retriedSubmissionId = randomUUID();

function submitCareRequest(
  { app, memberToken }: ChangeContext,
  clientRequestId = randomUUID()
) {
  return app.inject({
    method: "POST",
    url: "/v1/me/care-requests",
    headers: authorization(memberToken),
    payload: {
      clientRequestId,
      title: "Synthetic care request",
      body: bodyText,
      privacyLevel: "pastoral_only"
    }
  });
}

async function submittedCareRequestId(context: ChangeContext) {
  return expectResponseData(
    await submitCareRequest(context),
    careRequestSummarySchema,
    "submitted care request"
  ).id;
}

function createFollowUp(
  { app, adminToken }: ChangeContext,
  careRequestId: string,
  payload: Record<string, unknown>
) {
  return app.inject({
    method: "POST",
    url: `/v1/admin/care-requests/${careRequestId}/follow-ups`,
    headers: authorization(adminToken),
    payload: { clientRequestId: followUpRequestId, ...payload }
  });
}

async function careState(
  { app, adminToken }: ChangeContext,
  careRequestId: string | null
) {
  const requests = expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/care-requests",
      headers: authorization(adminToken)
    }),
    careRequestAdminListResponseSchema,
    "audited care requests"
  ).items;
  const followUps = careRequestId
    ? expectResponseData(
        await app.inject({
          method: "GET",
          url: `/v1/admin/care-requests/${careRequestId}/follow-ups`,
          headers: authorization(adminToken)
        }),
        careFollowUpListResponseSchema,
        "audited care follow-ups"
      ).items.length
    : 0;
  return {
    requests: requests.map(({ status, version }) => ({ status, version })),
    followUps
  };
}

async function auditRowsFor({ app, adminToken }: ChangeContext) {
  const rows = [];
  for (const resourceType of ["care_request", "care_follow_up"]) {
    const response = await app.inject({
      method: "GET",
      url: `/v1/admin/audit-logs?resourceType=${resourceType}&limit=100`,
      headers: authorization(adminToken)
    });
    rows.push(
      ...expectResponseData(
        response,
        auditLogListResponseSchema,
        `${resourceType} audit`
      ).items
    );
  }
  return rows;
}

// The change audits; reading the state for the test writes list audits.
async function auditActions(context: ChangeContext) {
  return (await auditRowsFor(context))
    .map((row) => row.action)
    .filter((action) => !action.endsWith(".list"))
    .sort();
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
