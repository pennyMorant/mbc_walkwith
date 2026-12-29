import {
  adminPrayerRequestApproveRequestSchema,
  adminPrayerRequestListQuerySchema,
  adminPrayerRequestUpdateRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import { deliverAfterCommit } from "../../notifications/deliver_after_commit.js";
import type { NotificationService } from "../../notifications/notification.service.js";
import { prayerUpdatePublishedNotificationKey } from "../../notifications/notification_intents.js";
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
      const page = await service.listAdmin(query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "prayer_request.list",
        resourceType: "prayer_request",
        resourceId: "list",
        afterJson: listAuditSnapshot(query, page.items.length)
      });
      return ok(page, listMeta(query.limit, page.nextCursor));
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
      // The approval queued the push in its transaction, on the decision its
      // audit row recorded (prayerApprovalNotification); it is sent now that
      // the approval committed. An approval rolled back by a failed audit
      // queued nothing.
      if (body.notifyApp && isBroadcastPrayerRequest(prayerRequest)) {
        await deliverAfterCommit(
          request.log,
          notificationService,
          prayerUpdatePublishedNotificationKey(prayerRequest.id),
          { prayerRequestId: prayerRequest.id }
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
