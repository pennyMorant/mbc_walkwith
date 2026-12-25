import {
  discipleshipAssignmentCreateRequestSchema,
  discipleshipAssignmentListQuerySchema,
  discipleshipJourneyCreateRequestSchema,
  discipleshipJourneyListQuerySchema,
  discipleshipJourneyUpdateRequestSchema,
  discipleshipStageCreateRequestSchema,
  discipleshipTaskCreateRequestSchema,
  discipleshipTaskProgressUpdateRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { DiscipleshipService } from "../../discipleship/discipleship.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

export async function registerAdminDiscipleshipRoutes(
  app: FastifyInstance,
  service: DiscipleshipService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/discipleship/journeys",
    { preHandler: permissionPreHandler("discipleship:read") },
    async (request) => {
      const query = parseRequest(
        discipleshipJourneyListQuerySchema,
        request.query
      );
      const page = await service.listJourneys(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/discipleship/journeys",
    { preHandler: permissionPreHandler("discipleship:manage") },
    async (request) => {
      const body = parseRequest(
        discipleshipJourneyCreateRequestSchema,
        request.body
      );
      const journey = await service.createJourney(
        body,
        request.adminUser?.id ?? null
      );
      return ok(journey);
    }
  );

  app.patch(
    "/v1/admin/discipleship/journeys/:journeyId",
    { preHandler: permissionPreHandler("discipleship:manage") },
    async (request) => {
      const params = parseRequest(journeyParamsSchema, request.params);
      const body = parseRequest(
        discipleshipJourneyUpdateRequestSchema,
        request.body ?? {}
      );
      const journey = await service.updateJourney(
        params.journeyId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(journey);
    }
  );

  app.post(
    "/v1/admin/discipleship/journeys/:journeyId/stages",
    { preHandler: permissionPreHandler("discipleship:manage") },
    async (request) => {
      const params = parseRequest(journeyParamsSchema, request.params);
      const body = parseRequest(
        discipleshipStageCreateRequestSchema,
        request.body
      );
      const stage = await service.createStage(
        params.journeyId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(stage);
    }
  );

  app.get(
    "/v1/admin/discipleship/journeys/:journeyId/stages",
    { preHandler: permissionPreHandler("discipleship:read") },
    async (request) => {
      const params = parseRequest(journeyParamsSchema, request.params);
      return ok({ items: await service.listStagesForJourney(params.journeyId) });
    }
  );

  app.post(
    "/v1/admin/discipleship/journeys/:journeyId/tasks",
    { preHandler: permissionPreHandler("discipleship:manage") },
    async (request) => {
      const params = parseRequest(journeyParamsSchema, request.params);
      const body = parseRequest(
        discipleshipTaskCreateRequestSchema,
        request.body
      );
      const task = await service.createTask(
        params.journeyId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(task);
    }
  );

  app.get(
    "/v1/admin/discipleship/journeys/:journeyId/tasks",
    { preHandler: permissionPreHandler("discipleship:read") },
    async (request) => {
      const params = parseRequest(journeyParamsSchema, request.params);
      return ok({ items: await service.listTasksForJourney(params.journeyId) });
    }
  );

  app.get(
    "/v1/admin/discipleship/assignments",
    { preHandler: permissionPreHandler("discipleship:read") },
    async (request) => {
      const query = parseRequest(
        discipleshipAssignmentListQuerySchema,
        request.query
      );
      const page = await service.listAssignments(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/discipleship/assignments",
    { preHandler: permissionPreHandler("discipleship:manage") },
    async (request) => {
      const body = parseRequest(
        discipleshipAssignmentCreateRequestSchema,
        request.body
      );
      const assignment = await service.createAssignment(
        body,
        request.adminUser?.id ?? null
      );
      return ok(assignment);
    }
  );

  app.patch(
    "/v1/admin/discipleship/assignments/:assignmentId/tasks/:taskId",
    { preHandler: permissionPreHandler("discipleship:manage") },
    async (request) => {
      const params = parseRequest(taskProgressParamsSchema, request.params);
      const body = parseRequest(
        discipleshipTaskProgressUpdateRequestSchema,
        request.body ?? {}
      );
      const progress = await service.updateTaskProgress(
        params.assignmentId,
        params.taskId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(progress);
    }
  );
}

const journeyParamsSchema = z.object({
  journeyId: z.string()
});

const taskProgressParamsSchema = z.object({
  assignmentId: z.string(),
  taskId: z.string()
});
