import {
  memberListQuerySchema,
  servingAdminAssignmentCreateRequestSchema,
  servingAdminAssignmentUpdateRequestSchema,
  servingAdminAvailabilityCreateRequestSchema,
  servingAssignmentListQuerySchema,
  servingAvailabilityListQuerySchema,
  servingCheckInListQuerySchema,
  servingCheckInUpsertRequestSchema,
  servingListQuerySchema,
  servingRoleUpdateRequestSchema,
  servingRoleUpsertRequestSchema,
  servingTeamUpdateRequestSchema,
  servingTeamUpsertRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { ServingService } from "../../serving/serving.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

// Every change is audited by the service in the change's transaction.
export async function registerAdminServingRoutes(
  app: FastifyInstance,
  service: ServingService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/serving/members",
    { preHandler: permissionPreHandler("serving:read") },
    async (request) => {
      const query = parseRequest(memberListQuerySchema, request.query);
      const page = await service.listMembers(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/admin/serving/teams",
    { preHandler: permissionPreHandler("serving:read") },
    async (request) =>
      ok({ items: await service.listTeams(parseRequest(servingListQuerySchema, request.query)) })
  );

  app.post(
    "/v1/admin/serving/teams",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const team = await service.createTeam(
        parseRequest(servingTeamUpsertRequestSchema, request.body),
        request.adminUser?.id ?? null
      );
      return ok(team);
    }
  );

  app.patch(
    "/v1/admin/serving/teams/:teamId",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const params = parseRequest(teamParamsSchema, request.params);
      const team = await service.updateTeam(
        params.teamId,
        parseRequest(servingTeamUpdateRequestSchema, request.body),
        request.adminUser?.id ?? null
      );
      return ok(team);
    }
  );

  app.get(
    "/v1/admin/serving/roles",
    { preHandler: permissionPreHandler("serving:read") },
    async (request) => {
      const query = parseRequest(servingRoleQuerySchema, request.query);
      return ok({ items: await service.listRoles(query) });
    }
  );

  app.post(
    "/v1/admin/serving/roles",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const role = await service.createRole(
        parseRequest(servingRoleUpsertRequestSchema, request.body),
        request.adminUser?.id ?? null
      );
      return ok(role);
    }
  );

  app.patch(
    "/v1/admin/serving/roles/:roleId",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const params = parseRequest(roleParamsSchema, request.params);
      const role = await service.updateRole(
        params.roleId,
        parseRequest(servingRoleUpdateRequestSchema, request.body),
        request.adminUser?.id ?? null
      );
      return ok(role);
    }
  );

  app.get(
    "/v1/admin/serving/assignments",
    { preHandler: permissionPreHandler("serving:read") },
    async (request) => {
      const query = parseRequest(servingAssignmentListQuerySchema, request.query);
      const page = await service.listAssignments(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/serving/assignments",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const assignment = await service.createAssignment(
        parseRequest(servingAdminAssignmentCreateRequestSchema, request.body),
        request.adminUser?.id ?? null
      );
      return ok(assignment);
    }
  );

  app.patch(
    "/v1/admin/serving/assignments/:assignmentId",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const params = parseRequest(assignmentParamsSchema, request.params);
      const assignment = await service.updateAssignment(
        params.assignmentId,
        parseRequest(servingAdminAssignmentUpdateRequestSchema, request.body),
        request.adminUser?.id ?? null
      );
      return ok(assignment);
    }
  );

  app.get(
    "/v1/admin/serving/availability",
    { preHandler: permissionPreHandler("serving:read") },
    async (request) => {
      const query = parseRequest(servingAvailabilityListQuerySchema, request.query);
      const page = await service.listAvailability(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/serving/availability",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const body = parseRequest(
        servingAdminAvailabilityCreateRequestSchema,
        request.body
      );
      const record = await service.createAvailability(
        body.userId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(record);
    }
  );

  app.get(
    "/v1/admin/serving/check-ins",
    { preHandler: permissionPreHandler("serving:read") },
    async (request) => {
      const query = parseRequest(servingCheckInListQuerySchema, request.query);
      const page = await service.listCheckIns(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/serving/assignments/:assignmentId/check-in",
    { preHandler: permissionPreHandler("serving:manage") },
    async (request) => {
      const params = parseRequest(assignmentParamsSchema, request.params);
      const body = parseRequest(
        servingCheckInUpsertRequestSchema,
        request.body ?? {}
      );
      const checkIn = await service.adminCheckInAssignment(
        params.assignmentId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(checkIn);
    }
  );
}

const teamParamsSchema = z.object({
  teamId: z.string()
});

const roleParamsSchema = z.object({
  roleId: z.string()
});

const assignmentParamsSchema = z.object({
  assignmentId: z.string()
});

const servingRoleQuerySchema = servingListQuerySchema.extend({
  teamId: z.string().optional()
});
