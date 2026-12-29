import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { parseRequest } from "../../shared/http/request_validation.js";
import type { MediaService } from "./media.service.js";

export async function registerMediaRoutes(
  app: FastifyInstance,
  service: MediaService
) {
  app.get("/v1/media/:mediaId/content", async (request, reply) => {
    const { mediaId } = parseRequest(mediaParamsSchema, request.params);
    const { size } = parseRequest(contentQuerySchema, request.query);
    const result = await service.readPublic(mediaId, size);
    reply.header("Content-Type", result.asset.mimeType);
    reply.header("Content-Length", String(result.sizeBytes));
    reply.header("Cache-Control", "no-store");
    reply.header("Cross-Origin-Resource-Policy", "cross-origin");
    return reply.send(result.stream);
  });
}

const contentQuerySchema = z.object({
  size: z.enum(["full", "preview"]).default("full")
});
const mediaParamsSchema = z.object({ mediaId: z.string().uuid() });
