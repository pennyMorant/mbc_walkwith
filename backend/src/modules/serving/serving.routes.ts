import {
  memberServingAssignmentListQuerySchema,
  memberServingRecordListQuerySchema,
  servingAssignmentActionRequestSchema,
  servingAvailabilityUpsertRequestSchema,
  servingCheckInUpsertRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import { requireMember } from "../members/auth/member-auth.middleware.js";
import type { ServingService } from "./serving.service.js";

// Every change is audited by the service in the change's transaction.
export async function registerServingRoutes(
  app: FastifyInstance,
  service: ServingService,
  memberAuthService: MemberAuthService
) {
  const memberPreHandler = requireMember(memberAuthService);

  app.get(
    "/v1/me/serving-assignments",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(memberServingAssignmentListQuerySchema, request.query);
      const page = await service.listAssignmentsForUser(request.member!.id, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/serving-assignments/:assignmentId/confirm",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(assignmentParamsSchema, request.params);
      const body = parseRequest(
        servingAssignmentActionRequestSchema,
        request.body ?? {}
      );
      const assignment = await service.confirmAssignment(
        params.assignmentId,
        request.member!.id,
        body
      );
      return ok(assignment);
    }
  );

  app.post(
    "/v1/serving-assignments/:assignmentId/leave-request",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(assignmentParamsSchema, request.params);
      const body = parseRequest(
        servingAssignmentActionRequestSchema,
        request.body ?? {}
      );
      const assignment = await service.requestLeave(
        params.assignmentId,
        request.member!.id,
        body
      );
      return ok(assignment);
    }
  );

  app.get(
    "/v1/me/serving-availability",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(memberServingRecordListQuerySchema, request.query);
      const page = await service.listAvailabilityForUser(request.member!.id, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/me/serving-check-ins",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(memberServingRecordListQuerySchema, request.query);
      const page = await service.listCheckInsForUser(request.member!.id, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/me/serving-availability",
    { preHandler: memberPreHandler },
    async (request) => {
      const body = parseRequest(
        servingAvailabilityUpsertRequestSchema,
        request.body ?? {}
      );
      const record = await service.createAvailability(
        request.member!.id,
        body,
        request.member!.id
      );
      return ok(record);
    }
  );

  app.post(
    "/v1/serving-assignments/:assignmentId/check-in",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(assignmentParamsSchema, request.params);
      const body = parseRequest(
        servingCheckInUpsertRequestSchema,
        request.body ?? {}
      );
      const checkIn = await service.checkInAssignment(
        params.assignmentId,
        request.member!.id,
        body
      );
      return ok(checkIn);
    }
  );
}

const assignmentParamsSchema = z.object({
  assignmentId: z.string()
});
