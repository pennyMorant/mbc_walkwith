import {
  type AdminPermission,
  type LifePost,
  type LifePostPublishNotification,
  lifePostPublishRequestSchema,
  lifePostRevisionHeaderSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import { adminPermissionDenied } from "../auth/admin-auth-errors.js";
import { roleHasPermission } from "../auth/admin-rbac.js";
import { lifePostNotFound } from "../../life/life-post-errors.js";
import type { LifePostService } from "../../life/life-post.service.js";
import type { LifePostMutationContext } from "../../life/life_post_mutation_policy.js";
import type { NotificationService } from "../../notifications/notification.service.js";
import { isWeeklyBulletinPost } from "../../notifications/notification_messages.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/**
 * Life post status changes are audited by LifePostService in their
 * transactions, not here. A publish that asks for the App notification
 * sends it here once the publish and its audit row committed.
 */
export async function registerAdminLifePostWorkflowRoutes(
  app: FastifyInstance,
  service: LifePostService,
  notificationService: NotificationService,
  permissionPreHandler: PermissionPreHandler
) {
  app.post(
    "/v1/admin/life-posts/:postId/publish",
    { preHandler: permissionPreHandler("life_posts:publish") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const body = parseRequest(lifePostPublishRequestSchema, request.body ?? {});
      if (
        body.content &&
        !roleHasPermission(request.adminUser!.role, "life_posts:update")
      ) {
        throw adminPermissionDenied("life_posts:update");
      }
      const post = await service.publish(
        params.postId,
        body,
        lifePostMutationContext(request)
      );
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      if (body.notifyApp) {
        await deliverPublishNotification(
          request,
          notificationService,
          post,
          body.notification
        );
      }
      return ok(post);
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/submit-review",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) =>
      changeStatus(request, (id, context) => service.submitReview(id, context))
  );

  app.post(
    "/v1/admin/life-posts/:postId/return-draft",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) =>
      changeStatus(request, (id, context) => service.returnDraft(id, context))
  );

  app.post(
    "/v1/admin/life-posts/:postId/archive",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) =>
      changeStatus(request, (id, context) => service.archive(id, context))
  );

  app.post(
    "/v1/admin/life-posts/:postId/unpublish",
    { preHandler: permissionPreHandler("life_posts:publish") },
    async (request) =>
      changeStatus(request, (id, context) => service.unpublish(id, context))
  );
}

async function changeStatus(
  request: FastifyRequest,
  change: (
    id: string,
    context: LifePostMutationContext
  ) => Promise<LifePost | null>
) {
  const params = parseRequest(postParamsSchema, request.params);
  const post = await change(params.postId, lifePostMutationContext(request));
  if (!post) {
    throw lifePostNotFound(params.postId);
  }
  return ok(post);
}

const postParamsSchema = z.object({
  postId: z.string()
});

export function lifePostMutationContext(
  request: FastifyRequest
): LifePostMutationContext {
  const revisionHeader = request.headers["x-life-post-revision"];
  return {
    canPublish: roleHasPermission(request.adminUser!.role, "life_posts:publish"),
    expectedRevision: parseRequest(
      lifePostRevisionHeaderSchema,
      Array.isArray(revisionHeader) ? revisionHeader[0] : revisionHeader
    ),
    actorUserId: request.adminUser?.id ?? null
  };
}

// A send that fails is logged and does not undo the publish. Device sends
// that fail are retried from their delivery task, and the dedupe key keeps a
// repeated publish from sending twice; a failure before the task was created
// leaves the publish without its push.
async function deliverPublishNotification(
  request: FastifyRequest,
  notificationService: NotificationService,
  post: LifePost,
  notification: LifePostPublishNotification | undefined
) {
  try {
    const result = isWeeklyBulletinPost(post)
      ? await notificationService.sendWeeklyBulletinPublished(
          post,
          notification
        )
      : await notificationService.sendLifePostPublished(post, notification);
    request.log.info(
      {
        postId: post.id,
        attempted: result.attempted,
        sent: result.sent,
        failed: result.failed,
        revokedTokens: result.revokedTokens
      },
      "Life post push processed after publish."
    );
  } catch (error) {
    request.log.warn(
      { err: error, postId: post.id },
      "Life post push notification failed after publish."
    );
  }
}
