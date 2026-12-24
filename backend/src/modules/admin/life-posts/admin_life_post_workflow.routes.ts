import {
  type AdminPermission,
  lifePostPublishRequestSchema,
  lifePostRevisionHeaderSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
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

export async function registerAdminLifePostWorkflowRoutes(
  app: FastifyInstance,
  service: LifePostService,
  notificationService: NotificationService,
  auditService: AuditService,
  permissionPreHandler: PermissionPreHandler
) {
  app.post(
    "/v1/admin/life-posts/:postId/publish",
    { preHandler: permissionPreHandler("life_posts:publish") },
    async (request, reply) => {
      const params = parseRequest(postParamsSchema, request.params);
      const body = parseRequest(lifePostPublishRequestSchema, request.body ?? {});
      if (
        body.content &&
        !roleHasPermission(request.adminUser!.role, "life_posts:update")
      ) {
        throw adminPermissionDenied("life_posts:update");
      }
      const context = lifePostMutationContext(request);
      const before = await service.getById(params.postId);
      if (!before) {
        throw lifePostNotFound(params.postId);
      }
      const post = await service.publish(params.postId, body, context);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      const notificationAudit = await deliverPublishNotification({
        request,
        notificationService,
        post,
        notifyApp: body.notifyApp,
        notification: body.notification
      });
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "life_post.publish",
        resourceType: "life_post",
        resourceId: post.id,
        beforeJson: before,
        afterJson: {
          post,
          notification: notificationAudit
        }
      });
      return ok(post);
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/submit-review",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request, reply) => {
      const params = parseRequest(postParamsSchema, request.params);
      const context = lifePostMutationContext(request);
      const before = await service.getById(params.postId);
      if (!before) {
        throw lifePostNotFound(params.postId);
      }
      const post = await service.submitReview(params.postId, context);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "life_post.submit_review",
        resourceType: "life_post",
        resourceId: post.id,
        beforeJson: before,
        afterJson: post
      });
      return ok(post);
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/return-draft",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request, reply) => {
      const params = parseRequest(postParamsSchema, request.params);
      const context = lifePostMutationContext(request);
      const before = await service.getById(params.postId);
      if (!before) {
        throw lifePostNotFound(params.postId);
      }
      const post = await service.returnDraft(params.postId, context);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "life_post.return_draft",
        resourceType: "life_post",
        resourceId: post.id,
        beforeJson: before,
        afterJson: post
      });
      return ok(post);
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/archive",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request, reply) => {
      const params = parseRequest(postParamsSchema, request.params);
      const context = lifePostMutationContext(request);
      const before = await service.getById(params.postId);
      if (!before) {
        throw lifePostNotFound(params.postId);
      }
      const post = await service.archive(params.postId, context);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "life_post.archive",
        resourceType: "life_post",
        resourceId: post.id,
        beforeJson: before,
        afterJson: post
      });
      return ok(post);
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/unpublish",
    { preHandler: permissionPreHandler("life_posts:publish") },
    async (request, reply) => {
      const params = parseRequest(postParamsSchema, request.params);
      const context = lifePostMutationContext(request);
      const before = await service.getById(params.postId);
      if (!before) {
        throw lifePostNotFound(params.postId);
      }
      const post = await service.unpublish(params.postId, context);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "life_post.unpublish",
        resourceType: "life_post",
        resourceId: post.id,
        beforeJson: before,
        afterJson: post
      });
      return ok(post);
    }
  );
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
    )
  };
}

async function deliverPublishNotification(input: {
  request: FastifyRequest;
  notificationService: NotificationService;
  post: Parameters<NotificationService["sendLifePostPublished"]>[0];
  notifyApp: boolean;
  notification: Parameters<NotificationService["sendLifePostPublished"]>[1];
}) {
  if (!input.notifyApp) {
    return { requested: false };
  }
  try {
    const result = isWeeklyBulletinPost(input.post)
      ? await input.notificationService.sendWeeklyBulletinPublished(
          input.post,
          input.notification
        )
      : await input.notificationService.sendLifePostPublished(
          input.post,
          input.notification
        );
    return {
      requested: true,
      type: isWeeklyBulletinPost(input.post)
        ? "weekly_bulletin_published"
        : "life_post_published",
      status: result.failed > 0 ? "retrying" : "sent",
      result
    };
  } catch (error) {
    input.request.log.warn(
      { err: error, postId: input.post.id },
      "Life post push notification failed after publish."
    );
    return {
      requested: true,
      status: "failed",
      error:
        error instanceof Error
          ? { message: error.message }
          : { message: "Notification delivery failed." }
    };
  }
}
