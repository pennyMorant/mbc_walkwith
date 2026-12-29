import {
  type AdminPermission,
  bibleKnowledgeListQuerySchema,
  bibleKnowledgeUpdateRequestSchema,
  bibleKnowledgeUpsertRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { BibleKnowledgeService } from "../../bible-knowledge/bible-knowledge.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

// The service audits every change in its transaction.
export async function registerAdminBibleKnowledgeRoutes(
  app: FastifyInstance,
  service: BibleKnowledgeService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/bible-knowledge",
    { preHandler: permissionPreHandler("bible_knowledge:read") },
    async (request) => {
      const query = parseRequest(bibleKnowledgeListQuerySchema, request.query);
      const page = await service.list(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/bible-knowledge",
    { preHandler: permissionPreHandler("bible_knowledge:update") },
    async (request) => {
      const body = parseRequest(
        bibleKnowledgeUpsertRequestSchema,
        request.body
      );
      return ok(await service.create(body, request.adminUser?.id ?? null));
    }
  );

  app.patch(
    "/v1/admin/bible-knowledge/:entityId",
    { preHandler: permissionPreHandler("bible_knowledge:update") },
    async (request) => {
      const params = parseRequest(entityParamsSchema, request.params);
      const query = parseRequest(entityKeyQuerySchema, request.query);
      const body = parseRequest(
        bibleKnowledgeUpdateRequestSchema,
        request.body
      );
      const key = {
        id: params.entityId,
        locale: query.locale,
        translationId: query.translationId
      };
      return ok(
        await service.update(key, body, request.adminUser?.id ?? null)
      );
    }
  );

  app.delete(
    "/v1/admin/bible-knowledge/:entityId",
    { preHandler: permissionPreHandler("bible_knowledge:update") },
    async (request) => {
      const params = parseRequest(entityParamsSchema, request.params);
      const query = parseRequest(entityKeyQuerySchema, request.query);
      const key = {
        id: params.entityId,
        locale: query.locale,
        translationId: query.translationId
      };
      return ok(await service.delete(key, request.adminUser?.id ?? null));
    }
  );
}

const entityParamsSchema = z.object({
  entityId: z.string()
});

const entityKeyQuerySchema = z.object({
  locale: z.string().default("en"),
  translationId: z.enum(["web", "cuvs", "cuvt"]).default("web")
});
