import {
  memberSharedPrayerRequestListQuerySchema,
  memberPrayerRequestListQuerySchema,
  prayerRequestCreateRequestSchema,
  prayerRequestListQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import { listMeta, ok } from "../../shared/http/api-response.js";
import {
  enforceAnonymousWriteRateLimit,
  type AnonymousWriteRateLimiter
} from "../../shared/http/anonymous-write-rate-limiter.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import {
  optionalMember,
  requireMember
} from "../members/auth/member-auth.middleware.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import type { PrayerService } from "./prayer.service.js";

/**
 * A prayer request is audited by PrayerService in its transaction, not here.
 */
export async function registerPrayerRoutes(
  app: FastifyInstance,
  service: PrayerService,
  memberAuthService: MemberAuthService,
  anonymousWriteRateLimiter?: AnonymousWriteRateLimiter
) {
  app.get("/v1/prayer-requests", async (request) => {
    const query = parseRequest(prayerRequestListQuerySchema, request.query);
    const page = await service.listVisible(query);
    return ok(page, listMeta(query.limit, page.nextCursor));
  });

  app.post(
    "/v1/prayer-requests",
    { preHandler: optionalMember(memberAuthService) },
    async (request, reply) => {
      await enforceAnonymousWriteRateLimit(
        request,
        reply,
        anonymousWriteRateLimiter,
        "prayer_request"
      );
      const body = parseRequest(prayerRequestCreateRequestSchema, request.body);
      const prayerRequest = await service.create(body, request.member?.id);
      return ok(publicPrayerRequest(prayerRequest));
    }
  );

  app.get(
    "/v1/member/prayer-requests",
    { preHandler: requireMember(memberAuthService) },
    async (request) => {
      const query = parseRequest(
        memberPrayerRequestListQuerySchema,
        request.query
      );
      const page = await service.listByAuthor(request.member!.id, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/member/prayer-requests/shared",
    { preHandler: requireMember(memberAuthService) },
    async (request) => {
      const query = parseRequest(
        memberSharedPrayerRequestListQuerySchema,
        request.query
      );
      const page = await service.listSharedForMember(
        request.member!.fellowshipGroupId,
        query
      );
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );
}

type PublicPrayerRequest = Awaited<ReturnType<PrayerService["create"]>>;

function publicPrayerRequest(prayerRequest: PublicPrayerRequest) {
  return {
    id: prayerRequest.id,
    title: prayerRequest.title,
    body: prayerRequest.body,
    visibility: prayerRequest.visibility,
    groupId: prayerRequest.groupId,
    status: prayerRequest.status,
    submitterName: prayerRequest.submitterName,
    createdAt: prayerRequest.createdAt,
    updatedAt: prayerRequest.updatedAt
  };
}
