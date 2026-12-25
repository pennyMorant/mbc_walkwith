import { randomUUID } from "node:crypto";
import { auditLogListResponseSchema } from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type Method = "GET" | "POST" | "PATCH";

type ChangeContext = {
  admin: Sender;
  member: Sender;
  memberId: string;
  groupId: string;
  courseId: string;
  teamId: string;
  roleId: string;
};
type Sender = (
  method: Method,
  url: string,
  payload?: object
) => Promise<{ statusCode: number; id: string; body: unknown }>;

type AuditedChange = {
  action: string;
  actor: "admin" | "member";
  prepare?: (context: ChangeContext) => Promise<string>;
  request: (
    context: ChangeContext,
    prepared: string
  ) => [method: Method, url: string, payload: object];
  // The fields the audit row holds, in the order of the snapshot.
  audited: string[];
};

const note = "Synthetic note that stays out of audit rows.";
const responseFields = [
  "id",
  "userId",
  "status",
  "startsAt",
  "hasResponseNote"
];
const groupFields = ["id", "status", "visibility", "capacity", "memberCount"];
const courseFields = [
  "id",
  "status",
  "visibility",
  "capacity",
  "enrolledCount",
  "lessonCount"
];
const materialFields = [
  "id",
  "groupId",
  "materialType",
  "materialId",
  "status",
  "dueAt"
];
const lessonFields = ["id", "courseId", "status", "position"];
const assignmentFields = [
  "id",
  "teamId",
  "roleId",
  "userId",
  "status",
  "startsAt"
];
const availabilityFields = [
  "id",
  "userId",
  "startsAt",
  "endsAt",
  "status",
  "hasNote"
];
const checkInFields = ["id", "assignmentId", "userId", "status", "hasNote"];

const availability = {
  clientRequestId: randomUUID(),
  startsAt: "2032-03-01T09:00:00.000Z",
  endsAt: "2032-03-01T11:00:00.000Z",
  status: "available",
  note
};
const material = {
  clientRequestId: randomUUID(),
  materialType: "manual",
  materialId: "synthetic-material",
  title: "Synthetic material",
  status: "assigned"
};
const lesson = {
  clientRequestId: randomUUID(),
  title: "Synthetic lesson",
  status: "scheduled",
  position: 2
};
// The retry sends the id of the request that failed.
const clientRequestId = randomUUID();

/**
 * Every admin and member change to groups, courses and serving: when the
 * audit write fails, the request answers a retryable 500 and nothing
 * changed; the retry makes the change once and audits it once.
 */
const changes: AuditedChange[] = [
  {
    action: "group.create",
    actor: "admin",
    request: () => [
      "POST",
      "/v1/admin/groups",
      {
        clientRequestId,
        name: "New group",
        visibility: "members",
        status: "draft"
      }
    ],
    audited: groupFields
  },
  {
    action: "group.update",
    actor: "admin",
    request: ({ groupId }) => [
      "PATCH",
      `/v1/admin/groups/${groupId}`,
      { status: "paused" }
    ],
    audited: groupFields
  },
  {
    action: "group.material.assign",
    actor: "admin",
    request: ({ groupId }) => [
      "POST",
      `/v1/admin/groups/${groupId}/materials`,
      material
    ],
    audited: materialFields
  },
  {
    action: "group.material.update",
    actor: "admin",
    prepare: async ({ admin, groupId }) =>
      (await admin("POST", `/v1/admin/groups/${groupId}/materials`, material))
        .id,
    request: ({ groupId }, materialId) => [
      "PATCH",
      `/v1/admin/groups/${groupId}/materials/${materialId}`,
      { status: "completed" }
    ],
    audited: materialFields
  },
  {
    action: "group.attendance.upsert",
    actor: "admin",
    prepare: async ({ admin, member, groupId }) => {
      const { id } = await member(
        "POST",
        `/v1/groups/${groupId}/applications`,
        {}
      );
      await admin("PATCH", `/v1/admin/groups/${groupId}/applications/${id}`, {
        status: "approved"
      });
      return id;
    },
    request: ({ groupId, memberId }) => [
      "POST",
      `/v1/admin/groups/${groupId}/attendance`,
      {
        meetingDate: "2032-01-04T18:00:00.000Z",
        memberUserId: memberId,
        status: "present",
        note
      }
    ],
    audited: [
      "id",
      "groupId",
      "meetingDate",
      "memberUserId",
      "status",
      "hasNote"
    ]
  },
  {
    action: "course.create",
    actor: "admin",
    request: () => [
      "POST",
      "/v1/admin/courses",
      {
        clientRequestId,
        title: "New course",
        visibility: "members",
        status: "draft"
      }
    ],
    audited: courseFields
  },
  {
    action: "course.update",
    actor: "admin",
    request: ({ courseId }) => [
      "PATCH",
      `/v1/admin/courses/${courseId}`,
      { status: "closed" }
    ],
    audited: courseFields
  },
  {
    action: "course.lesson.create",
    actor: "admin",
    request: ({ courseId }) => [
      "POST",
      `/v1/admin/courses/${courseId}/lessons`,
      lesson
    ],
    audited: lessonFields
  },
  {
    action: "course.lesson.update",
    actor: "admin",
    prepare: async ({ admin, courseId }) =>
      (await admin("POST", `/v1/admin/courses/${courseId}/lessons`, lesson)).id,
    request: ({ courseId }, lessonId) => [
      "PATCH",
      `/v1/admin/courses/${courseId}/lessons/${lessonId}`,
      { status: "published" }
    ],
    audited: lessonFields
  },
  {
    action: "course.enrollment.update",
    actor: "admin",
    prepare: async ({ member, courseId }) =>
      (await member("POST", `/v1/courses/${courseId}/enrollments`, {})).id,
    request: ({ courseId }, enrollmentId) => [
      "PATCH",
      `/v1/admin/courses/${courseId}/enrollments/${enrollmentId}`,
      { status: "completed" }
    ],
    audited: ["id", "courseId", "userId", "status", "completedLessonCount"]
  },
  {
    action: "serving.team.create",
    actor: "admin",
    request: () => [
      "POST",
      "/v1/admin/serving/teams",
      { clientRequestId, name: "New team", status: "active" }
    ],
    audited: ["id", "status"]
  },
  {
    action: "serving.team.update",
    actor: "admin",
    request: ({ teamId }) => [
      "PATCH",
      `/v1/admin/serving/teams/${teamId}`,
      { status: "paused" }
    ],
    audited: ["id", "status"]
  },
  {
    action: "serving.role.create",
    actor: "admin",
    request: ({ teamId }) => [
      "POST",
      "/v1/admin/serving/roles",
      { clientRequestId, teamId, name: "New role", status: "active" }
    ],
    audited: ["id", "teamId", "status"]
  },
  {
    action: "serving.role.update",
    actor: "admin",
    request: ({ roleId }) => [
      "PATCH",
      `/v1/admin/serving/roles/${roleId}`,
      { status: "paused" }
    ],
    audited: ["id", "teamId", "status"]
  },
  {
    action: "serving.assignment.create",
    actor: "admin",
    request: (context) => [
      "POST",
      "/v1/admin/serving/assignments",
      assignment(context)
    ],
    audited: assignmentFields
  },
  {
    action: "serving.assignment.update",
    actor: "admin",
    prepare: assigned,
    request: (_, assignmentId) => [
      "PATCH",
      `/v1/admin/serving/assignments/${assignmentId}`,
      { status: "cancelled", note }
    ],
    audited: assignmentFields
  },
  {
    action: "serving.availability.create",
    actor: "admin",
    request: ({ memberId }) => [
      "POST",
      "/v1/admin/serving/availability",
      { ...availability, userId: memberId }
    ],
    audited: availabilityFields
  },
  {
    action: "serving.assignment.check_in",
    actor: "admin",
    prepare: assigned,
    request: (_, assignmentId) => [
      "POST",
      `/v1/admin/serving/assignments/${assignmentId}/check-in`,
      { status: "checked_in", note }
    ],
    audited: checkInFields
  },
  {
    action: "serving.assignment.confirm",
    actor: "member",
    prepare: assigned,
    request: (_, assignmentId) => [
      "POST",
      `/v1/serving-assignments/${assignmentId}/confirm`,
      { note }
    ],
    audited: responseFields
  },
  {
    action: "serving.assignment.leave_request",
    actor: "member",
    prepare: assigned,
    request: (_, assignmentId) => [
      "POST",
      `/v1/serving-assignments/${assignmentId}/leave-request`,
      { note }
    ],
    audited: responseFields
  },
  {
    action: "serving.availability.create",
    actor: "member",
    request: () => ["POST", "/v1/me/serving-availability", availability],
    audited: availabilityFields
  },
  {
    action: "serving.assignment.check_in",
    actor: "member",
    prepare: assigned,
    request: (_, assignmentId) => [
      "POST",
      `/v1/serving-assignments/${assignmentId}/check-in`,
      { status: "checked_in", note }
    ],
    audited: checkInFields
  }
];

describe("group, course and serving audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(changes)(
    "rolls back $action by the $actor with its failed audit and audits the retry once",
    async ({ action, actor, prepare, request, audited }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const context = await changeContext(app);
      const prepared = (await prepare?.(context)) ?? "";
      const send = () => context[actor](...request(context, prepared));
      const unchanged = await state(context);

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await send();
      expect(failed.statusCode).toBe(500);
      expect(failed.body).toMatchObject({ error: { retryable: true } });
      auditWrite.mockRestore();
      expect(await state(context)).toEqual(unchanged);

      const retried = await send();
      expect(retried.statusCode).toBe(200);
      expect(await state(context)).not.toEqual(unchanged);

      const response = await app.inject({
        method: "GET",
        url: `/v1/admin/audit-logs?action=${action}&limit=50`,
        headers: { authorization: `Bearer ${(await login(app)).accessToken}` }
      });
      const rows = expectResponseData(
        response,
        auditLogListResponseSchema,
        `${action} audit`
      ).items.filter((row) => row.resourceId === retried.id);
      expect(rows).toHaveLength(1);
      expect(Object.keys(rows[0]!.afterJson as object)).toEqual(audited);
      if (actor === "member") {
        expect(rows[0]!.actorUserId).toBe(context.memberId);
      } else {
        expect(rows[0]!.actorUserId).not.toBe(context.memberId);
        expect(rows[0]!.actorUserId).not.toBeNull();
      }
      expect(JSON.stringify(rows)).not.toContain(note);

      await harness.close();
    }
  );
});

async function changeContext(app: TestApp): Promise<ChangeContext> {
  const { accessToken } = await login(app);
  const member = await loginMember(app, {
    email: "ministry-audit-failure@example.com",
    displayName: "Ministry Audit Member"
  });
  const admin = sender(app, accessToken);
  const teamId = (
    await admin("POST", "/v1/admin/serving/teams", {
      clientRequestId: randomUUID(),
      name: "Audited team",
      status: "active"
    })
  ).id;
  return {
    admin,
    member: sender(app, member.accessToken),
    memberId: member.memberId,
    groupId: (
      await admin("POST", "/v1/admin/groups", {
        clientRequestId: randomUUID(),
        name: "Audited group",
        visibility: "members",
        status: "active"
      })
    ).id,
    courseId: (
      await admin("POST", "/v1/admin/courses", {
        clientRequestId: randomUUID(),
        title: "Audited course",
        visibility: "members",
        status: "open"
      })
    ).id,
    teamId,
    roleId: (
      await admin("POST", "/v1/admin/serving/roles", {
        clientRequestId: randomUUID(),
        teamId,
        name: "Audited role",
        status: "active"
      })
    ).id
  };
}

function sender(app: TestApp, token: string): Sender {
  return async (method, url, payload) => {
    const response = await app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      ...(payload ? { payload } : {})
    });
    const body = response.json();
    return { statusCode: response.statusCode, id: body.data?.id, body };
  };
}

function assignment({ teamId, roleId, memberId }: ChangeContext) {
  return {
    clientRequestId,
    teamId,
    roleId,
    userId: memberId,
    title: "Synthetic assignment",
    startsAt: "2032-02-01T09:00:00.000Z",
    status: "scheduled"
  };
}

async function assigned(context: ChangeContext) {
  return (
    await context.admin(
      "POST",
      "/v1/admin/serving/assignments",
      assignment(context)
    )
  ).id;
}

/** Everything the admin reads about groups, courses and serving. */
function state({ admin, groupId, courseId }: ChangeContext) {
  return Promise.all(
    [
      "/v1/admin/groups",
      `/v1/admin/groups/${groupId}/materials`,
      `/v1/admin/groups/${groupId}/attendance`,
      "/v1/admin/courses",
      `/v1/admin/courses/${courseId}/lessons`,
      `/v1/admin/courses/${courseId}/enrollments`,
      "/v1/admin/serving/teams",
      "/v1/admin/serving/roles",
      "/v1/admin/serving/assignments",
      "/v1/admin/serving/availability",
      "/v1/admin/serving/check-ins"
    ].map(async (url) => {
      const { statusCode, body } = await admin("GET", url);
      expect(statusCode).toBe(200);
      return (body as { data: unknown }).data;
    })
  );
}
