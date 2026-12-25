import { memberDiscipleshipAssignmentListQuerySchema } from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import { listMeta, ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import { requireMember } from "../members/auth/member-auth.middleware.js";
import type { DiscipleshipService } from "./discipleship.service.js";

export async function registerDiscipleshipRoutes(
  app: FastifyInstance,
  service: DiscipleshipService,
  memberAuthService: MemberAuthService
) {
  const memberPreHandler = requireMember(memberAuthService);

  app.get(
    "/v1/me/discipleship",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(memberDiscipleshipAssignmentListQuerySchema, request.query);
      const page = await service.listMemberAssignments(request.member!.id, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );
}
