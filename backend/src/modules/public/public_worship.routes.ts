import type { FastifyInstance } from "fastify";

import { ok } from "../../shared/http/api-response.js";
import type { WorshipService } from "../worship/worship.service.js";

export async function registerPublicWorshipRoutes(
  app: FastifyInstance,
  service: WorshipService
) {
  app.get("/v1/public/worship", async () =>
    ok({ worship: await service.forVisitors() })
  );
}
