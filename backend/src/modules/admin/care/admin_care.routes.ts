import {
  careFollowUpCreateRequestSchema,
  careRequestListQuerySchema,
  careRequestUpdateRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import type { CareService } from "../../care/care.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

export async function registerAdminCareRoutes(
  app: FastifyInstance,
  service: CareService,
  auditService: AuditService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/care-assignees",
    { preHandler: permissionPreHandler("care:read") },
    async (request) => {
      const assignees = await service.listAssignees();
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "care.assignee.list",
        resourceType: "care_assignee",
        resourceId: "list",
        afterJson: { count: assignees.length }
      });
      return ok({ items: assignees });
    }
  );

  app.get(
    "/v1/admin/care-requests",
    { preHandler: permissionPreHandler("care:read") },
    async (request) => {
      const query = parseRequest(careRequestListQuerySchema, request.query);
      const page = await service.listForAdmin(query, request.adminUser!);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "care.request.list",
        resourceType: "care_request",
        resourceId: "list",
        afterJson: careRequestListAuditSnapshot(query, page.items.length)
      });
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/admin/care-requests/:careRequestId",
    { preHandler: permissionPreHandler("care:read") },
    async (request) => {
      const params = parseRequest(careParamsSchema, request.params);
      const careRequest = await service.getForAdmin(
        params.careRequestId,
        request.adminUser!
      );
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "care.request.view",
        resourceType: "care_request",
        resourceId: careRequest.id,
        afterJson: { careRequestId: careRequest.id }
      });
      return ok(careRequest);
    }
  );

  // The service audits an update or follow-up in its transaction.
  app.patch(
    "/v1/admin/care-requests/:careRequestId",
    { preHandler: permissionPreHandler("care:manage") },
    async (request) => {
      const params = parseRequest(careParamsSchema, request.params);
      const body = parseRequest(
        careRequestUpdateRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.updateForAdmin(
          params.careRequestId,
          body,
          request.adminUser!
        )
      );
    }
  );

  app.get(
    "/v1/admin/care-requests/:careRequestId/follow-ups",
    { preHandler: permissionPreHandler("care:read") },
    async (request) => {
      const params = parseRequest(careParamsSchema, request.params);
      const followUps = await service.listFollowUpsForAdmin(
        params.careRequestId,
        request.adminUser!
      );
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "care.follow_up.list",
        resourceType: "care_request",
        resourceId: params.careRequestId,
        afterJson: {
          careRequestId: params.careRequestId,
          count: followUps.length
        }
      });
      return ok({
        items: followUps
      });
    }
  );

  app.post(
    "/v1/admin/care-requests/:careRequestId/follow-ups",
    { preHandler: permissionPreHandler("care:manage") },
    async (request) => {
      const params = parseRequest(careParamsSchema, request.params);
      const body = parseRequest(careFollowUpCreateRequestSchema, request.body);
      return ok(
        await service.createFollowUpForAdmin(
          params.careRequestId,
          request.adminUser!,
          body
        )
      );
    }
  );
}

const careParamsSchema = z.object({
  careRequestId: z.string()
});

function careRequestListAuditSnapshot(
  query: ReturnType<typeof careRequestListQuerySchema.parse>,
  count: number
) {
  return {
    status: query.status,
    hasUserId: Boolean(query.userId),
    hasQuery: Boolean(query.query?.trim()),
    queryLength: query.query?.length ?? 0,
    limit: query.limit,
    count
  };
}
