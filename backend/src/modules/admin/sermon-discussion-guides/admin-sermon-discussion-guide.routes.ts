import {
  sermonDiscussionGuideCreateRequestSchema,
  sermonDiscussionGuideListQuerySchema,
  sermonDiscussionGuideUpdateRequestSchema,
  sermonDiscussionResponseListQuerySchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { SermonDiscussionGuideService } from "../../sermon-discussion-guides/sermon-discussion-guide.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

// The service audits every change in its transaction.
export async function registerAdminSermonDiscussionGuideRoutes(
  app: FastifyInstance,
  service: SermonDiscussionGuideService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/sermon-discussion-guides",
    { preHandler: permissionPreHandler("sermon_guides:read") },
    async (request) => {
      const query = parseRequest(
        sermonDiscussionGuideListQuerySchema,
        request.query
      );
      const page = await service.listGuides(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/sermon-discussion-guides",
    { preHandler: permissionPreHandler("sermon_guides:manage") },
    async (request) => {
      const body = parseRequest(
        sermonDiscussionGuideCreateRequestSchema,
        request.body
      );
      return ok(await service.createGuide(body, request.adminUser?.id ?? null));
    }
  );

  app.patch(
    "/v1/admin/sermon-discussion-guides/:guideId",
    { preHandler: permissionPreHandler("sermon_guides:manage") },
    async (request) => {
      const params = parseRequest(guideParamsSchema, request.params);
      const body = parseRequest(
        sermonDiscussionGuideUpdateRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.updateGuide(
          params.guideId,
          body,
          request.adminUser?.id ?? null
        )
      );
    }
  );

  app.get(
    "/v1/admin/sermon-discussion-guides/:guideId/responses",
    { preHandler: permissionPreHandler("sermon_guides:read") },
    async (request) => {
      const params = parseRequest(guideParamsSchema, request.params);
      const rawQuery =
        typeof request.query === "object" && request.query !== null
          ? request.query
          : {};
      const query = parseRequest(sermonDiscussionResponseListQuerySchema, {
        ...rawQuery,
        guideId: params.guideId,
        status: "shared_with_group"
      });
      const page = await service.listResponses(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.patch(
    "/v1/admin/sermon-discussion-guides/responses/:responseId/hide",
    { preHandler: permissionPreHandler("sermon_guides:manage") },
    async (request) => {
      const params = parseRequest(responseParamsSchema, request.params);
      return ok(
        await service.hideResponse(
          params.responseId,
          request.adminUser?.id ?? null
        )
      );
    }
  );
}

const guideParamsSchema = z.object({
  guideId: z.string()
});

const responseParamsSchema = z.object({
  responseId: z.string()
});
