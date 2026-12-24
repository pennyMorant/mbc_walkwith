import {
  type AdminPermission,
  type LifePost,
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
import { deliverAfterCommit } from "../../notifications/deliver_after_commit.js";
import type { NotificationService } from "../../notifications/notification.service.js";
import { lifePostPublishNotificationKey } from "../../notifications/notification_intents.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/**
 * Life post status changes are audited by LifePostService in their
 * transactions, not here. A publish that asks for the App notification
 * queues it in the same transaction; it is sent here once the publish
 * committed.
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
      // A publish rolled back by a failed audit queued nothing. A send that
      // fails or never runs leaves the queued tasks to the retry scheduler,
      // and their dedupe keys keep a repeated publish from sending twice.
      if (body.notifyApp) {
        await deliverAfterCommit(
          request.log,
          notificationService,
          lifePostPublishNotificationKey(post),
          { postId: post.id }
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
