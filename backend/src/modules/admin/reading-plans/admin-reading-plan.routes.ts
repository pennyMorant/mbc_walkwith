import {
  readingPlanAssignmentCreateRequestSchema,
  readingPlanAssignmentListQuerySchema,
  readingPlanCreateRequestSchema,
  readingPlanDayUpsertRequestSchema,
  readingPlanListQuerySchema,
  readingPlanUpdateRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { ReadingPlanService } from "../../reading-plans/reading-plan.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

// The service audits every change in its transaction.
export async function registerAdminReadingPlanRoutes(
  app: FastifyInstance,
  service: ReadingPlanService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/reading-plans",
    { preHandler: permissionPreHandler("reading_plans:read") },
    async (request) => {
      const query = parseRequest(readingPlanListQuerySchema, request.query);
      const page = await service.listPlans(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/reading-plans",
    { preHandler: permissionPreHandler("reading_plans:manage") },
    async (request) => {
      const body = parseRequest(readingPlanCreateRequestSchema, request.body);
      return ok(await service.createPlan(body, request.adminUser?.id ?? null));
    }
  );

  app.patch(
    "/v1/admin/reading-plans/:planId",
    { preHandler: permissionPreHandler("reading_plans:manage") },
    async (request) => {
      const params = parseRequest(planParamsSchema, request.params);
      const body = parseRequest(
        readingPlanUpdateRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.updatePlan(
          params.planId,
          body,
          request.adminUser?.id ?? null
        )
      );
    }
  );

  app.get(
    "/v1/admin/reading-plans/:planId/days",
    { preHandler: permissionPreHandler("reading_plans:read") },
    async (request) => {
      const params = parseRequest(planParamsSchema, request.params);
      return ok({ items: await service.listAdminDays(params.planId) });
    }
  );

  app.post(
    "/v1/admin/reading-plans/:planId/days",
    { preHandler: permissionPreHandler("reading_plans:manage") },
    async (request) => {
      const params = parseRequest(planParamsSchema, request.params);
      const body = parseRequest(
        readingPlanDayUpsertRequestSchema,
        request.body
      );
      return ok(
        await service.upsertDay(
          params.planId,
          body,
          request.adminUser?.id ?? null
        )
      );
    }
  );

  app.get(
    "/v1/admin/reading-plans/assignments",
    { preHandler: permissionPreHandler("reading_plans:read") },
    async (request) => {
      const query = parseRequest(
        readingPlanAssignmentListQuerySchema,
        request.query
      );
      const page = await service.listAssignments(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/reading-plans/assignments",
    { preHandler: permissionPreHandler("reading_plans:manage") },
    async (request) => {
      const body = parseRequest(
        readingPlanAssignmentCreateRequestSchema,
        request.body
      );
      return ok(
        await service.createAssignment(body, request.adminUser?.id ?? null)
      );
    }
  );
}

const planParamsSchema = z.object({
  planId: z.string()
});
