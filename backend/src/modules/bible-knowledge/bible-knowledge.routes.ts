import { bibleKnowledgeListQuerySchema } from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import { listMeta, ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { BibleKnowledgeService } from "./bible-knowledge.service.js";

export async function registerBibleKnowledgeRoutes(
  app: FastifyInstance,
  service: BibleKnowledgeService
) {
  app.get("/v1/bible-knowledge", async (request) => {
    const query = parseRequest(bibleKnowledgeListQuerySchema, request.query);
    const page = await service.list({ ...query, status: "published" });
    return ok(page, listMeta(query.limit, page.nextCursor));
  });
}
