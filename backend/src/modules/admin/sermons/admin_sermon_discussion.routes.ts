import {
  sermonDiscussionSaveRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { SermonDiscussionGuideService } from "../../sermon-discussion-guides/sermon-discussion-guide.service.js";
import { roleHasPermission } from "../auth/admin-rbac.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

/** The discussion part of a sermon; the service audits each save. */
export async function registerAdminSermonDiscussionRoutes(
  app: FastifyInstance,
  service: SermonDiscussionGuideService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/sermons/:sermonId/discussion",
    { preHandler: permissionPreHandler("sermons:read") },
    async (request) => {
      const { sermonId } = parseRequest(sermonParamsSchema, request.params);
      return ok(await service.getForSermon(sermonId));
    }
  );

  app.put(
    "/v1/admin/sermons/:sermonId/discussion",
    { preHandler: permissionPreHandler("sermons:update") },
    async (request) => {
      const { sermonId } = parseRequest(sermonParamsSchema, request.params);
      const body = parseRequest(sermonDiscussionSaveRequestSchema, request.body);
      const admin = request.adminUser!;
      return ok(
        await service.saveForSermon(sermonId, body, {
          id: admin.id,
          canPublish: roleHasPermission(admin.role, "sermons:publish")
        })
      );
    }
  );
}

const sermonParamsSchema = z.object({
  sermonId: z.string()
});
