import {
  type AdminPermission,
  lifeImageUploadQuerySchema,
  lifePostCreateRequestSchema,
  lifePostListQuerySchema,
  lifePostNotificationTranslationRequestSchema,
  lifePostUpdateRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { appError, isAppError } from "../../../shared/http/app-error.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import {
  lifeImageUploadBodyInvalid,
  lifePostNotificationTranslationNotAllowed,
  lifePostNotFound
} from "../../life/life-post-errors.js";
import { uploadLifePostImage } from "../../life/life_post_image_upload.js";
import type { MediaService } from "../../media/media.service.js";
import type { LifePostService } from "../../life/life-post.service.js";
import type { NotificationService } from "../../notifications/notification.service.js";
import { registerAdminLifePostRegistrationRoutes } from "./admin_life_post_registrations.routes.js";
import {
  lifePostMutationContext,
  registerAdminLifePostWorkflowRoutes
} from "./admin_life_post_workflow.routes.js";
import type { AiService } from "../../ai/ai.service.js";
import type { AiManagementService } from "../../ai/ai-management.service.js";
import { AiRateLimiter, enforceAiRateLimit } from "../../ai/ai-rate-limiter.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/**
 * Life post changes and image uploads are audited in their transactions,
 * not here. AI notification translations are audited here.
 */
export async function registerAdminLifePostRoutes(
  app: FastifyInstance,
  service: LifePostService,
  mediaService: MediaService,
  notificationService: NotificationService,
  auditService: AuditService,
  aiService: AiService,
  aiManagementService: AiManagementService,
  aiRateLimiter: AiRateLimiter,
  permissionPreHandler: PermissionPreHandler
) {
  await registerAdminLifePostRegistrationRoutes(
    app,
    service,
    auditService,
    permissionPreHandler
  );
  await registerAdminLifePostWorkflowRoutes(
    app,
    service,
    notificationService,
    permissionPreHandler
  );

  app.post(
    "/v1/admin/life-posts/:postId/notification-translation",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request, reply) => {
      await permissionPreHandler("ai:use")(request, reply);
      const params = parseRequest(postParamsSchema, request.params);
      const input = parseRequest(lifePostNotificationTranslationRequestSchema, request.body);
      const post = await service.getById(params.postId);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      if (post.status === "published" || post.status === "archived") {
        throw lifePostNotificationTranslationNotAllowed(params.postId, post.status);
      }
      await aiManagementService.assertBudgetForTask("content_translation", {
        inputCharacters: (input.title?.length ?? 0) + (input.body?.length ?? 0)
      });
      enforceAiRateLimit(reply, await aiRateLimiter.check("admin", request.adminUser!.id), "admin");
      try {
        const translated = await aiService.translateContent(input.targetLocale, {
          ...(input.title ? { title: input.title } : {}),
          ...(input.body ? { body: input.body } : {})
        });
        await auditService.record({ actorUserId: request.adminUser!.id, action: "ai.content_translation.generate", resourceType: "life_post_notification", resourceId: params.postId, afterJson: { outcome: "generated", task: "content_translation", locale: input.targetLocale, provider: translated.provider, model: translated.model, usage: translated.usage, latencyMs: translated.latencyMs, operation: "life_post_notification" } });
        return ok(translated.fields);
      } catch (error) {
        await auditService.record({ actorUserId: request.adminUser!.id, action: "ai.content_translation.failed", resourceType: "life_post_notification", resourceId: params.postId, afterJson: { outcome: "failed", task: "content_translation", locale: input.targetLocale, error: isAppError(error) ? { code: error.code, category: error.category, sourceLayer: error.sourceLayer, retryable: error.retryable } : { code: "internal_error" }, operation: "life_post_notification" } });
        throw error;
      }
    }
  );

  app.get(
    "/v1/admin/life-posts",
    { preHandler: permissionPreHandler("life_posts:read") },
    async (request) => {
      const query = parseRequest(lifePostListQuerySchema, request.query);
      const page = await service.list(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/admin/life-posts/:postId",
    { preHandler: permissionPreHandler("life_posts:read") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const post = await service.getById(params.postId);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      return ok(post);
    }
  );

  app.post(
    "/v1/admin/life-posts/images",
    {
      bodyLimit: 8 * 1024 * 1024,
      // Before the body is read: a stranger must not fill the memory.
      onRequest: permissionPreHandler("life_posts:update")
    },
    async (request) => {
      if (!Buffer.isBuffer(request.body)) {
        throw lifeImageUploadBodyInvalid();
      }
      const { clientRequestId, previewBytes } = parseRequest(
        lifeImageUploadQuerySchema,
        request.query
      );
      const image = await uploadLifePostImage(
        mediaService,
        {
          clientRequestId,
          previewBytes,
          buffer: request.body,
          fileName: decodeFileNameHeader(
            headerValue(request.headers["x-file-name"])
          ),
          mimeType:
            headerValue(request.headers["content-type"]) ??
            "application/octet-stream"
        },
        request.adminUser?.id ?? null
      );
      const imageUrl = image.url ?? "";
      return ok({
        mediaId: image.id,
        imageUrl,
        previewUrl: image.previewUrl ?? imageUrl
      });
    }
  );

  app.post(
    "/v1/admin/life-posts",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const body = parseRequest(lifePostCreateRequestSchema, request.body);
      assertNotDirectPublish(body);
      const post = await service.create(body, request.adminUser?.id ?? null);
      return ok(post);
    }
  );

  app.patch(
    "/v1/admin/life-posts/:postId",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const body = parseRequest(lifePostUpdateRequestSchema, request.body);
      assertNotDirectPublish(body);
      const post = await service.update(
        params.postId,
        body,
        lifePostMutationContext(request)
      );
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      return ok(post);
    }
  );

  app.delete(
    "/v1/admin/life-posts/:postId",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const deleted = await service.delete(
        params.postId,
        lifePostMutationContext(request)
      );
      if (!deleted) {
        throw lifePostNotFound(params.postId);
      }
      return ok({ deleted: true });
    }
  );
}

const postParamsSchema = z.object({
  postId: z.string()
});

function assertNotDirectPublish(body: { status?: string | undefined }) {
  if (body.status === "published") {
    throw appError({
      code: "life_post_direct_publish_not_allowed",
      message: "Use the publish action to publish life posts.",
      statusCode: 400,
      category: "state_conflict",
      sourceLayer: "surface",
      recoverable: true,
      retryable: false,
      nextAction: "use_publish_action"
    });
  }
}

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function decodeFileNameHeader(value: string | undefined): string {
  if (!value) {
    return "life-image";
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
