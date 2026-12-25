import {
  groupApplicationRequestSchema,
  groupApplicationWithdrawalRequestSchema,
  groupMaterialAssignmentListQuerySchema,
  ministryGroupListQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import {
  optionalMember,
  requireMember
} from "../members/auth/member-auth.middleware.js";
import type { GroupService } from "./group.service.js";

/**
 * Application intents are audited by GroupService in the change's
 * transaction, not here.
 */
export async function registerGroupRoutes(
  app: FastifyInstance,
  service: GroupService,
  memberAuthService: MemberAuthService
) {
  const optionalMemberPreHandler = optionalMember(memberAuthService);
  const memberPreHandler = requireMember(memberAuthService);

  app.get(
    "/v1/groups",
    { preHandler: optionalMemberPreHandler },
    async (request) => {
      const query = parseRequest(ministryGroupListQuerySchema, request.query);
      const page = await service.listVisible(
        query,
        request.member?.id ?? null
      );
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/groups/:groupId",
    { preHandler: optionalMemberPreHandler },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      return ok(
        await service.getVisibleById(
          params.groupId,
          request.member?.id ?? null
        )
      );
    }
  );

  app.get(
    "/v1/me/groups",
    { preHandler: memberPreHandler },
    async (request) => ok({ items: await service.listMine(request.member!.id) })
  );

  app.get(
    "/v1/member/groups/:groupId/materials",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const query = parseRequest(
        groupMaterialAssignmentListQuerySchema,
        request.query
      );
      const page = await service.listMaterialAssignmentsForMember(
        params.groupId,
        request.member!.id,
        query
      );
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/groups/:groupId/applications",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(groupParamsSchema, request.params);
      const body = parseRequest(
        groupApplicationRequestSchema,
        request.body ?? {}
      );
      const attempt = await service.applyToGroup(
        params.groupId,
        request.member!,
        body
      );
      return ok(attempt.application);
    }
  );

  app.patch(
    "/v1/groups/:groupId/applications/:applicationId",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(applicationParamsSchema, request.params);
      const body = parseRequest(
        groupApplicationWithdrawalRequestSchema,
        request.body ?? {}
      );
      const attempt = await service.withdrawApplication(
        params.groupId,
        params.applicationId,
        request.member!.id,
        body
      );
      return ok(attempt.application);
    }
  );
}

const groupParamsSchema = z.object({
  groupId: z.string()
});

const applicationParamsSchema = groupParamsSchema.extend({
  applicationId: z.string()
});
