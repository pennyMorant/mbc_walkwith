import {
  groupApplicationListQuerySchema,
  groupApplicationReviewRequestSchema,
  groupAttendanceSaveRequestSchema,
  groupMaterialAssignmentCreateRequestSchema,
  groupMaterialAssignmentListQuerySchema,
  groupMaterialAssignmentUpdateRequestSchema,
  groupMeetingListQuerySchema,
  groupMembershipAddRequestSchema,
  groupMembershipListQuerySchema,
  groupMembershipUpdateRequestSchema,
  ministryGroupCreateRequestSchema,
  ministryGroupListQuerySchema,
  ministryGroupUpdateRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { GroupService } from "../../groups/group.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

// Every change is audited by the service in the change's transaction.
export async function registerAdminGroupRoutes(
  app: FastifyInstance,
  service: GroupService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/groups",
    { preHandler: permissionPreHandler("groups:read") },
    async (request) => {
      const query = parseRequest(ministryGroupListQuerySchema, request.query);
      const page = await service.list(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/groups",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const body = parseRequest(ministryGroupCreateRequestSchema, request.body);
      const group = await service.create(
        body,
        request.adminUser?.id ?? null
      );
      return ok(group);
    }
  );

  app.patch(
    "/v1/admin/groups/:groupId",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const body = parseRequest(ministryGroupUpdateRequestSchema, request.body);
      const group = await service.update(
        params.groupId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(group);
    }
  );

  app.get(
    "/v1/admin/groups/:groupId/applications",
    { preHandler: permissionPreHandler("groups:read") },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const query = parseRequest(
        groupApplicationListQuerySchema,
        request.query
      );
      const page = await service.listApplications(params.groupId, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.patch(
    "/v1/admin/groups/:groupId/applications/:applicationId",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const params = parseRequest(applicationParamsSchema, request.params);
      const body = parseRequest(
        groupApplicationReviewRequestSchema,
        request.body ?? {}
      );
      const attempt = await service.reviewApplication(
        params.groupId,
        params.applicationId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(attempt.application);
    }
  );

  app.get(
    "/v1/admin/groups/:groupId/memberships",
    { preHandler: permissionPreHandler("groups:read") },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const query = parseRequest(groupMembershipListQuerySchema, request.query);
      const page = await service.listMemberships(params.groupId, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/groups/:groupId/memberships",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const body = parseRequest(groupMembershipAddRequestSchema, request.body);
      const attempt = await service.addMember(
        params.groupId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(attempt.membership);
    }
  );

  app.patch(
    "/v1/admin/groups/:groupId/memberships/:userId",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const params = parseRequest(membershipParamsSchema, request.params);
      const body = parseRequest(
        groupMembershipUpdateRequestSchema,
        request.body
      );
      const attempt = await service.updateMembership(
        params.groupId,
        params.userId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(attempt.membership);
    }
  );

  app.get(
    "/v1/admin/groups/:groupId/materials",
    { preHandler: permissionPreHandler("groups:read") },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const query = parseRequest(
        groupMaterialAssignmentListQuerySchema,
        request.query
      );
      const page = await service.listMaterialAssignments(params.groupId, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/groups/:groupId/materials",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const body = parseRequest(
        groupMaterialAssignmentCreateRequestSchema,
        request.body
      );
      const assignment = await service.createMaterialAssignment(
        params.groupId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(assignment);
    }
  );

  app.patch(
    "/v1/admin/groups/:groupId/materials/:assignmentId",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const params = parseRequest(materialParamsSchema, request.params);
      const body = parseRequest(
        groupMaterialAssignmentUpdateRequestSchema,
        request.body ?? {}
      );
      const assignment = await service.updateMaterialAssignment(
        params.groupId,
        params.assignmentId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(assignment);
    }
  );

  app.get(
    "/v1/admin/groups/:groupId/attendance",
    { preHandler: permissionPreHandler("groups:read") },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const query = parseRequest(groupMeetingListQuerySchema, request.query);
      const page = await service.listMeetings(params.groupId, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/admin/groups/:groupId/attendance/:date",
    { preHandler: permissionPreHandler("groups:read") },
    async (request) => {
      const params = parseRequest(meetingParamsSchema, request.params);
      return ok(await service.getAttendance(params.groupId, params.date));
    }
  );

  app.put(
    "/v1/admin/groups/:groupId/attendance/:date",
    { preHandler: permissionPreHandler("groups:manage") },
    async (request) => {
      const params = parseRequest(meetingParamsSchema, request.params);
      const body = parseRequest(groupAttendanceSaveRequestSchema, request.body);
      return ok(
        await service.saveAttendance(
          params.groupId,
          params.date,
          body,
          request.adminUser?.id ?? null
        )
      );
    }
  );
}

const groupParamsSchema = z.object({
  groupId: z.string()
});

const meetingParamsSchema = groupParamsSchema.extend({
  date: z.string().date()
});

const applicationParamsSchema = groupParamsSchema.extend({
  applicationId: z.string()
});

const membershipParamsSchema = groupParamsSchema.extend({
  userId: z.string()
});

const materialParamsSchema = groupParamsSchema.extend({
  assignmentId: z.string()
});
