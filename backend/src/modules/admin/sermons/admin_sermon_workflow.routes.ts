import {
  sermonRevisionHeaderSchema,
  type AdminPermission,
  type Sermon
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import { deliverAfterCommit } from "../../notifications/deliver_after_commit.js";
import type { NotificationService } from "../../notifications/notification.service.js";
import { sermonPublishedNotificationKey } from "../../notifications/notification_intents.js";
import {
  publishPermissionDenied,
  sermonNotFound
} from "../../sermons/sermon-errors.js";
import type {
  SermonMutationContext,
  SermonService
} from "../../sermons/sermon.service.js";
import type { SermonStatusChange } from "../../sermons/sermon_audit.js";
import { roleHasPermission } from "../auth/admin-rbac.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

export async function registerAdminSermonWorkflowRoutes(
  app: FastifyInstance,
  service: SermonService,
  notificationService: NotificationService,
  permissionPreHandler: PermissionPreHandler
) {
  app.post(
    "/v1/admin/sermons/:sermonId/publish",
    { preHandler: permissionPreHandler("sermons:update") },
    async (request) => {
      const params = parseRequest(sermonParamsSchema, request.params);
      const before = await service.getById(params.sermonId);
      if (!before) {
        throw sermonNotFound(params.sermonId);
      }
      if (!roleHasPermission(request.adminUser!.role, "sermons:publish")) {
        throw publishPermissionDenied(params.sermonId);
      }
      const sermon = await service.publish(
        params.sermonId,
        sermonMutationContext(request)
      );
      if (!sermon) {
        throw sermonNotFound(params.sermonId);
      }
      await notifySermonPublished(request, notificationService, sermon);
      return ok(sermon);
    }
  );

  app.post(
    "/v1/admin/sermons/:sermonId/submit-review",
    { preHandler: permissionPreHandler("sermons:update") },
    async (request) => updateStatus(request, service, "needs_review")
  );

  app.post(
    "/v1/admin/sermons/:sermonId/return-draft",
    { preHandler: permissionPreHandler("sermons:update") },
    async (request) => updateStatus(request, service, "draft")
  );

  app.post(
    "/v1/admin/sermons/:sermonId/mark-failed",
    { preHandler: permissionPreHandler("sermons:update") },
    async (request) => updateStatus(request, service, "failed")
  );

  app.post(
    "/v1/admin/sermons/:sermonId/archive",
    { preHandler: permissionPreHandler("sermons:update") },
    async (request) => {
      const params = parseRequest(sermonParamsSchema, request.params);
      const before = await service.getById(params.sermonId);
      if (!before) {
        throw sermonNotFound(params.sermonId);
      }
      assertCanChangePublishedSermon(request, before);
      const sermon = await service.archive(
        params.sermonId,
        sermonMutationContext(request)
      );
      if (!sermon) {
        throw sermonNotFound(params.sermonId);
      }
      return ok(sermon);
    }
  );

  app.delete(
    "/v1/admin/sermons/:sermonId",
    { preHandler: permissionPreHandler("sermons:update") },
    async (request) => {
      const params = parseRequest(sermonParamsSchema, request.params);
      const before = await service.getById(params.sermonId);
      if (!before) {
        throw sermonNotFound(params.sermonId);
      }
      assertCanChangePublishedSermon(request, before);
      const deleted = await service.delete(
        params.sermonId,
        sermonMutationContext(request)
      );
      if (!deleted) {
        throw sermonNotFound(params.sermonId);
      }
      return ok({ deleted: true });
    }
  );
}

const sermonParamsSchema = z.object({
  sermonId: z.string()
});

async function updateStatus(
  request: FastifyRequest,
  service: SermonService,
  status: SermonStatusChange
) {
  const params = parseRequest(sermonParamsSchema, request.params);
  const before = await service.getById(params.sermonId);
  if (!before) {
    throw sermonNotFound(params.sermonId);
  }
  assertCanChangePublishedSermon(request, before);
  const sermon = await service.changeStatus(
    params.sermonId,
    status,
    sermonMutationContext(request)
  );
  if (!sermon) {
    throw sermonNotFound(params.sermonId);
  }
  return ok(sermon);
}

export function assertCanChangePublishedSermon(
  request: FastifyRequest,
  sermon: Sermon
) {
  if (
    sermon.status === "published" &&
    !roleHasPermission(request.adminUser!.role, "sermons:publish")
  ) {
    throw publishPermissionDenied(sermon.id);
  }
}

export function sermonMutationContext(
  request: FastifyRequest
): SermonMutationContext {
  const revisionHeader = request.headers["x-sermon-revision"];
  return {
    canPublish: roleHasPermission(request.adminUser!.role, "sermons:publish"),
    expectedRevision: parseRequest(
      sermonRevisionHeaderSchema,
      Array.isArray(revisionHeader) ? revisionHeader[0] : revisionHeader
    ),
    actorUserId: request.adminUser?.id ?? null
  };
}

/**
 * Sends the new sermon notification once the change that published the
 * sermon committed: the change queued it in its transaction with its audit
 * row, so a change rolled back by a failed audit queued nothing. A send that
 * fails or never runs leaves the queued tasks to the retry scheduler, and
 * their dedupe keys keep a repeated publish from sending twice.
 */
export async function notifySermonPublished(
  request: FastifyRequest,
  notificationService: NotificationService,
  sermon: Sermon
) {
  if (sermon.status !== "published") {
    return;
  }
  await deliverAfterCommit(
    request.log,
    notificationService,
    sermonPublishedNotificationKey(sermon.id),
    { sermonId: sermon.id }
  );
}
