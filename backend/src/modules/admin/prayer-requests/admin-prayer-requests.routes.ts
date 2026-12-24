import {
  adminPrayerRequestApproveRequestSchema,
  adminPrayerRequestListQuerySchema,
  adminPrayerRequestUpdateRequestSchema,
  type AdminPermission,
  type AdminPrayerRequest
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import type { NotificationService } from "../../notifications/notification.service.js";
import { prayerRequestNotFound } from "../../prayer/prayer-errors.js";
import type { PrayerService } from "../../prayer/prayer.service.js";
import { isBroadcastPrayerRequest } from "../../prayer/prayer_notification.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/**
 * Moderation changes are audited by PrayerService in their transaction; the
 * list audit stays here, written before the answer.
 */
export async function registerAdminPrayerRequestRoutes(
  app: FastifyInstance,
  service: PrayerService,
  notificationService: NotificationService,
  auditService: AuditService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/prayer-requests",
    { preHandler: permissionPreHandler("prayer:read") },
    async (request) => {
      const query = parseRequest(
        adminPrayerRequestListQuerySchema,
        request.query
      );
      const requests = await service.listAdmin(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "prayer_request.list",
        resourceType: "prayer_request",
        resourceId: "list",
        afterJson: listAuditSnapshot(query, requests.length)
      });
      return ok({ items: requests });
    }
  );

  app.patch(
    "/v1/admin/prayer-requests/:requestId",
    { preHandler: permissionPreHandler("prayer:moderate") },
    async (request) => {
      const params = parseRequest(requestParamsSchema, request.params);
      const body = parseRequest(
        adminPrayerRequestUpdateRequestSchema,
        request.body
      );
      const prayerRequest = await service.moderate(
        params.requestId,
        body,
        request.adminUser?.id ?? null
      );
      if (!prayerRequest) {
        throw prayerRequestNotFound(params.requestId);
      }
      return ok(prayerRequest);
    }
  );

  app.post(
    "/v1/admin/prayer-requests/:requestId/approve",
    { preHandler: permissionPreHandler("prayer:moderate") },
    async (request) => {
      const params = parseRequest(requestParamsSchema, request.params);
      const body = parseRequest(
        adminPrayerRequestApproveRequestSchema,
        request.body ?? {}
      );
      const prayerRequest = await service.approve(
        params.requestId,
        body,
        request.adminUser?.id ?? null
      );
      if (!prayerRequest) {
        throw prayerRequestNotFound(params.requestId);
      }
      // After the approval and its audit row committed, on the decision the
      // row recorded (prayerApprovalNotification). An approval rolled back
      // by a failed audit sends nothing.
      if (body.notifyApp && isBroadcastPrayerRequest(prayerRequest)) {
        await deliverPrayerUpdateNotification(
          request,
          notificationService,
          prayerRequest
        );
      }
      return ok(prayerRequest);
    }
  );

  app.post(
    "/v1/admin/prayer-requests/:requestId/hide",
    { preHandler: permissionPreHandler("prayer:moderate") },
    async (request) => {
      const params = parseRequest(requestParamsSchema, request.params);
      const body = parseRequest(hideRequestSchema, request.body);
      const prayerRequest = await service.hide(
        params.requestId,
        body.moderationNote,
        request.adminUser?.id ?? null
      );
      if (!prayerRequest) {
        throw prayerRequestNotFound(params.requestId);
      }
      return ok(prayerRequest);
    }
  );

  app.post(
    "/v1/admin/prayer-requests/:requestId/archive",
    { preHandler: permissionPreHandler("prayer:moderate") },
    async (request) => {
      const params = parseRequest(requestParamsSchema, request.params);
      const prayerRequest = await service.archive(
        params.requestId,
        request.adminUser?.id ?? null
      );
      if (!prayerRequest) {
        throw prayerRequestNotFound(params.requestId);
      }
      return ok(prayerRequest);
    }
  );

  app.delete(
    "/v1/admin/prayer-requests/:requestId",
    { preHandler: permissionPreHandler("prayer:moderate") },
    async (request) => {
      const params = parseRequest(requestParamsSchema, request.params);
      const deleted = await service.delete(
        params.requestId,
        request.adminUser?.id ?? null
      );
      if (!deleted) {
        throw prayerRequestNotFound(params.requestId);
      }
      return ok({ deleted: true });
    }
  );
}

const requestParamsSchema = z.object({
  requestId: z.string()
});

const hideRequestSchema = z.object({
  moderationNote: z.string().trim().max(1000).default("")
});

function listAuditSnapshot(
  query: ReturnType<typeof adminPrayerRequestListQuerySchema.parse>,
  count: number
) {
  return {
    limit: query.limit,
    status: query.status,
    visibility: query.visibility,
    groupId: query.groupId,
    hasQuery: Boolean(query.query?.trim()),
    queryLength: query.query?.length ?? 0,
    count
  };
}

// A send that fails is logged; the approval stays committed. Device sends
// that fail are retried from their delivery task; a failure before the task
// was created leaves the approval without its push (see
// docs/features/prayer_moderation.md).
async function deliverPrayerUpdateNotification(
  request: FastifyRequest,
  notificationService: NotificationService,
  prayerRequest: AdminPrayerRequest & { visibility: "public" | "members" }
) {
  try {
    const result =
      await notificationService.sendPrayerUpdatePublished(prayerRequest);
    request.log.info(
      {
        prayerRequestId: prayerRequest.id,
        attempted: result.attempted,
        sent: result.sent,
        failed: result.failed,
        revokedTokens: result.revokedTokens
      },
      "Prayer update push processed after approval."
    );
  } catch (error) {
    request.log.warn(
      { err: error, prayerRequestId: prayerRequest.id },
      "Prayer update push notification failed after approval."
    );
  }
}
