import {
  type AdminPermission,
  calendarDateSchema,
  worshipScheduleSaveRequestSchema,
  worshipServiceSaveRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { WorshipService } from "../../worship/worship.service.js";

type PermissionPreHandler = (
  permission: AdminPermission
) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

const paramsSchema = z.object({ date: calendarDateSchema });

/** The weekly service and its videos. The service audits its changes. */
export async function registerAdminWorshipRoutes(
  app: FastifyInstance,
  service: WorshipService,
  permission: PermissionPreHandler
) {
  app.get(
    "/v1/admin/worship",
    { preHandler: permission("worship:read") },
    async () => ok(await service.overview())
  );

  app.put(
    "/v1/admin/worship/schedule",
    { preHandler: permission("worship:manage") },
    async (request) =>
      ok(
        await service.saveSchedule(
          parseRequest(worshipScheduleSaveRequestSchema, request.body),
          request.adminUser?.id ?? null
        )
      )
  );

  app.put(
    "/v1/admin/worship/services/:date",
    { preHandler: permission("worship:manage") },
    async (request) => {
      const { date } = parseRequest(paramsSchema, request.params);
      return ok(
        await service.saveVideo(
          date,
          parseRequest(worshipServiceSaveRequestSchema, request.body),
          request.adminUser?.id ?? null
        )
      );
    }
  );
}
