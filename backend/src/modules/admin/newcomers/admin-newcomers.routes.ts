import {
  newcomerFollowUpCreateRequestSchema,
  newcomerListQuerySchema,
  newcomerUpdateRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { NewcomerService } from "../../newcomers/newcomer.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

// The service audits every change in its transaction.
export async function registerAdminNewcomerRoutes(
  app: FastifyInstance,
  service: NewcomerService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/newcomers",
    { preHandler: permissionPreHandler("newcomers:read") },
    async (request) => {
      const query = parseRequest(newcomerListQuerySchema, request.query);
      const page = await service.list(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/admin/newcomers/:newcomerId",
    { preHandler: permissionPreHandler("newcomers:read") },
    async (request) => {
      const params = parseRequest(newcomerParamsSchema, request.params);
      return ok(await service.getById(params.newcomerId));
    }
  );

  app.patch(
    "/v1/admin/newcomers/:newcomerId",
    { preHandler: permissionPreHandler("newcomers:manage") },
    async (request) => {
      const params = parseRequest(newcomerParamsSchema, request.params);
      const body = parseRequest(
        newcomerUpdateRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.update(
          params.newcomerId,
          body,
          request.adminUser?.id ?? null
        )
      );
    }
  );

  app.get(
    "/v1/admin/newcomers/:newcomerId/follow-ups",
    { preHandler: permissionPreHandler("newcomers:read") },
    async (request) => {
      const params = parseRequest(newcomerParamsSchema, request.params);
      return ok({ items: await service.listFollowUps(params.newcomerId) });
    }
  );

  app.post(
    "/v1/admin/newcomers/:newcomerId/follow-ups",
    { preHandler: permissionPreHandler("newcomers:manage") },
    async (request) => {
      const params = parseRequest(newcomerParamsSchema, request.params);
      const body = parseRequest(
        newcomerFollowUpCreateRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.createFollowUp(
          params.newcomerId,
          request.adminUser
            ? { id: request.adminUser.id, name: request.adminUser.name }
            : null,
          body
        )
      );
    }
  );
}

const newcomerParamsSchema = z.object({
  newcomerId: z.string()
});
