import {
  type AdminPermission,
  eventCheckInCodeCreateRequestSchema,
  eventRegistrationAdminCreateRequestSchema,
  eventRegistrationListQuerySchema,
  eventRegistrationUpdateRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import { lifePostNotFound } from "../../life/life-post-errors.js";
import type { LifePostService } from "../../life/life-post.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/**
 * Registration changes (check-in code, offline registration, admin update)
 * are audited by the services inside the registration lock, with the change.
 * The routes audit only the reads they answer: the list and the export.
 */
export async function registerAdminLifePostRegistrationRoutes(
  app: FastifyInstance,
  service: LifePostService,
  auditService: AuditService,
  permissionPreHandler: PermissionPreHandler
) {
  app.post(
    "/v1/admin/life-posts/:postId/check-in-code",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const body = parseRequest(
        eventCheckInCodeCreateRequestSchema,
        request.body ?? {}
      );
      const code = await service.createOrRotateEventCheckInCode(
        params.postId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(code);
    }
  );

  app.get(
    "/v1/admin/life-posts/:postId/registrations",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const query = parseRequest(
        eventRegistrationListQuerySchema,
        request.query
      );
      const post = await service.getById(params.postId);
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      const page = await service.listRegistrations(params.postId, query);
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "life_post.registrations.list",
        resourceType: "life_post",
        resourceId: params.postId,
        afterJson: {
          count: page.items.length,
          total: page.total,
          status: query.status ?? null,
          limit: query.limit,
          offset: query.offset,
          queryApplied: Boolean(query.query)
        }
      });
      return ok(page);
    }
  );

  app.post(
    "/v1/admin/life-posts/:postId/registrations",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const body = parseRequest(
        eventRegistrationAdminCreateRequestSchema,
        request.body ?? {}
      );
      const registration = await service.createRegistrationForAdmin(
        params.postId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(registration);
    }
  );

  app.patch(
    "/v1/admin/life-posts/:postId/registrations/:registrationId",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const params = parseRequest(registrationParamsSchema, request.params);
      const body = parseRequest(
        eventRegistrationUpdateRequestSchema,
        request.body ?? {}
      );
      const registration = await service.updateRegistration(
        params.postId,
        params.registrationId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(registration);
    }
  );

  app.get(
    "/v1/admin/life-posts/:postId/registrations/export",
    { preHandler: permissionPreHandler("life_posts:update") },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const result = await service.exportRegistrationsCsv(params.postId);
      if (!result) {
        throw lifePostNotFound(params.postId);
      }
      const filename = `event-registrations-${params.postId}.csv`;
      await auditService.record({
        actorUserId: request.adminUser?.id ?? null,
        action: "life_post.registrations.export",
        resourceType: "life_post",
        resourceId: params.postId,
        afterJson: {
          filename,
          byteLength: Buffer.byteLength(result.csv, "utf8")
        }
      });
      return ok({
        filename,
        contentType: "text/csv",
        csv: result.csv
      });
    }
  );
}

const postParamsSchema = z.object({
  postId: z.string()
});

const registrationParamsSchema = z.object({
  postId: z.string(),
  registrationId: z.string()
});
