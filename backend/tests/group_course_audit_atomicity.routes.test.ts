import { randomUUID } from "node:crypto";
import {
  auditLogListResponseSchema,
  courseEnrollmentListResponseSchema,
  courseSchema,
  groupApplicationListResponseSchema,
  groupApplicationSchema,
  groupMembershipListResponseSchema,
  ministryGroupSchema
} from "@mbc/api-contracts";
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
  memberId: string;
  // The group or course the change is made in.
  resourceId: string;
};

type AuditedChange = {
  change: string;
  action: string;
  // What a real duplicate of the change is audited as.
  duplicate: string;
  resourceType: string;
  setup: (app: TestApp, adminToken: string) => Promise<string>;
  prepare: (context: ChangeContext) => Promise<string | null>;
  send: (
    context: ChangeContext,
    prepared: string | null
  ) => Promise<InjectResponse>;
  state: (context: ChangeContext) => Promise<unknown>;
  before: unknown;
  after: unknown;
};

/**
 * A group or course change and its audit row commit in one transaction.
 * When the audit write fails, the change rolls back too, so the retry makes
 * the change and audits it, instead of finding it done and auditing only a
 * duplicate.
 */
const auditedChanges: AuditedChange[] = [
  {
    change: "group-submit",
    action: "group.application.submit",
    duplicate: "group.application.duplicate",
    resourceType: "group_application",
    setup: createGroup,
    prepare: async () => null,
    send: (context) => submitApplication(context),
    state: groupState,
    before: { applications: [], memberships: [] },
    after: { applications: ["submitted"], memberships: [] }
  },
  {
    change: "group-withdraw",
    action: "group.application.withdraw",
    duplicate: "group.application.withdraw_duplicate",
    resourceType: "group_application",
    setup: createGroup,
    prepare: submittedApplicationId,
    send: ({ app, memberToken, resourceId }, applicationId) =>
      app.inject({
        method: "PATCH",
        url: `/v1/groups/${resourceId}/applications/${applicationId}`,
        headers: authorization(memberToken),
        payload: { status: "withdrawn" }
      }),
    state: groupState,
    before: { applications: ["submitted"], memberships: [] },
    after: { applications: ["withdrawn"], memberships: [] }
  },
  {
    change: "group-review",
    action: "group.application.review",
    duplicate: "group.application.review_duplicate",
    resourceType: "group_application",
    setup: createGroup,
    prepare: submittedApplicationId,
    send: (context, applicationId) => approve(context, applicationId!),
    state: groupState,
    before: { applications: ["submitted"], memberships: [] },
    after: { applications: ["approved"], memberships: ["active"] }
  },
  {
    change: "group-membership",
    action: "group.membership.update",
    duplicate: "group.membership.update_duplicate",
    resourceType: "group_membership",
    setup: createGroup,
    prepare: async (context) => {
      const approval = await approve(
        context,
        (await submittedApplicationId(context))!
      );
      expect(approval.statusCode).toBe(200);
      return null;
    },
    send: ({ app, adminToken, memberId, resourceId }) =>
      app.inject({
        method: "PATCH",
        url: `/v1/admin/groups/${resourceId}/memberships/${memberId}`,
        headers: authorization(adminToken),
        payload: { status: "inactive" }
      }),
    state: groupState,
    before: { applications: ["approved"], memberships: ["active"] },
    after: { applications: ["approved"], memberships: ["inactive"] }
  },
  {
    change: "course-enroll",
    action: "course.enrollment.submit",
    duplicate: "course.enrollment.duplicate",
    resourceType: "course_enrollment",
    setup: createCourse,
    prepare: async () => null,
    send: ({ app, memberToken, resourceId }) =>
      app.inject({
        method: "POST",
        url: `/v1/courses/${resourceId}/enrollments`,
        headers: authorization(memberToken),
        payload: {}
      }),
    state: async ({ app, adminToken, resourceId }) =>
      expectResponseData(
        await app.inject({
          method: "GET",
          url: `/v1/admin/courses/${resourceId}/enrollments`,
          headers: authorization(adminToken)
        }),
        courseEnrollmentListResponseSchema,
        "audited course enrollments"
      ).items.map((enrollment) => enrollment.status),
    before: [],
    after: ["enrolled"]
  }
];

describe("group and course audit atomicity", () => {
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
        displayName: "Audit Failure Member"
      });
      const context: ChangeContext = {
        app,
        adminToken,
        memberToken: member.accessToken,
        memberId: member.memberId,
        resourceId: await audited.setup(app, adminToken)
      };
      const prepared = await audited.prepare(context);

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await audited.send(context, prepared);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await audited.state(context)).toEqual(audited.before);

      const retried = await audited.send(context, prepared);
      expect(retried.statusCode).toBe(200);
      expect(await audited.state(context)).toEqual(audited.after);
      const actions = (await auditRows(app, adminToken, audited.resourceType))
        .map((row) => row.action);
      expect(actions.filter((action) => action === audited.action)).toHaveLength(
        1
      );
      expect(actions).not.toContain(audited.duplicate);

      await harness.close();
    }
  );
});

async function createGroup(app: TestApp, adminToken: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/admin/groups",
    headers: authorization(adminToken),
    payload: {
      clientRequestId: randomUUID(),
      name: "Audit Atomicity Group",
      visibility: "members",
      status: "active"
    }
  });
  return expectResponseData(response, ministryGroupSchema, "audited group").id;
}

async function createCourse(app: TestApp, adminToken: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/admin/courses",
    headers: authorization(adminToken),
    payload: {
      clientRequestId: randomUUID(),
      title: "Audit Atomicity Course",
      visibility: "members",
      status: "open"
    }
  });
  return expectResponseData(response, courseSchema, "audited course").id;
}

function submitApplication({ app, memberToken, resourceId }: ChangeContext) {
  return app.inject({
    method: "POST",
    url: `/v1/groups/${resourceId}/applications`,
    headers: authorization(memberToken),
    payload: {}
  });
}

async function submittedApplicationId(context: ChangeContext) {
  return expectResponseData(
    await submitApplication(context),
    groupApplicationSchema,
    "submitted group application"
  ).id;
}

function approve(
  { app, adminToken, resourceId }: ChangeContext,
  applicationId: string
) {
  return app.inject({
    method: "PATCH",
    url: `/v1/admin/groups/${resourceId}/applications/${applicationId}`,
    headers: authorization(adminToken),
    payload: { status: "approved" }
  });
}

async function groupState({ app, adminToken, resourceId }: ChangeContext) {
  const applications = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/groups/${resourceId}/applications`,
      headers: authorization(adminToken)
    }),
    groupApplicationListResponseSchema,
    "audited group applications"
  ).items;
  const memberships = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/groups/${resourceId}/memberships`,
      headers: authorization(adminToken)
    }),
    groupMembershipListResponseSchema,
    "audited group memberships"
  ).items;
  return {
    applications: applications.map((application) => application.status),
    memberships: memberships.map((membership) => membership.status)
  };
}

async function auditRows(app: TestApp, adminToken: string, resourceType: string) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?resourceType=${resourceType}&limit=50`,
    headers: authorization(adminToken)
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    `${resourceType} audit`
  ).items;
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
