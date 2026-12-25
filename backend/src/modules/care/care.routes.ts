import {
  careRequestCreateRequestSchema,
  memberCareRequestListQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import { requireMember } from "../members/auth/member-auth.middleware.js";
import type { CareService } from "./care.service.js";

export async function registerCareRoutes(
  app: FastifyInstance,
  service: CareService,
  memberAuthService: MemberAuthService
) {
  const memberPreHandler = requireMember(memberAuthService);

  app.get(
    "/v1/me/care-requests",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(
        memberCareRequestListQuerySchema,
        request.query
      );
      const page = await service.listForUser(request.member!.id, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/me/care-requests/:careRequestId",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(careParamsSchema, request.params);
      return ok(
        await service.getForMember(params.careRequestId, request.member!.id)
      );
    }
  );

  app.post(
    "/v1/me/care-requests",
    { preHandler: memberPreHandler },
    async (request) => {
      const body = parseRequest(careRequestCreateRequestSchema, request.body);
      // The service audits the request in its transaction.
      return ok(await service.createForMember(request.member!, body));
    }
  );
}

const careParamsSchema = z.object({
  careRequestId: z.string()
});
