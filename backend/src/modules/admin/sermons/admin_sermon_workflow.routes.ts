import {
  sermonRevisionHeaderSchema,
  type AdminPermission,
  type Sermon
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { NotificationService } from "../../notifications/notification.service.js";
import {
  publishPermissionDenied,
  sermonNotFound
} from "../../sermons/sermon-errors.js";
import type {
  SermonMutationContext,
  SermonService
} from "../../sermons/sermon.service.js";
import {
  publishesSermon,
  type SermonStatusChange
} from "../../sermons/sermon_audit.js";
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
      await notifySermonPublished(
        app,
        notificationService,
        before.status,
        sermon
      );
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
 * Sends the sermon published push once the change that published the
 * sermon, and its audit row, committed: a change rolled back by a failed
 * audit sends nothing. A send that fails is logged and does not undo the
 * publish; device sends that fail are retried from their delivery task, and
 * the delivery dedupe key keeps a repeated publish from sending twice.
 */
export async function notifySermonPublished(
  app: FastifyInstance,
  notificationService: NotificationService,
  beforeStatus: Sermon["status"],
  sermon: Sermon
) {
  if (!publishesSermon(beforeStatus, sermon)) {
    return;
  }
  try {
    const result = await notificationService.sendSermonPublished(sermon);
    app.log.info(
      {
        sermonId: sermon.id,
        attempted: result.attempted,
        sent: result.sent,
        failed: result.failed,
        revokedTokens: result.revokedTokens
      },
      "sermon published push processed"
    );
  } catch (error) {
    app.log.warn(
      {
        sermonId: sermon.id,
        err: error
      },
      "sermon publish push failed"
    );
  }
}
