import { sermonDiscussionResponseCreateRequestSchema } from "@mbc/api-contracts";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../shared/http/api-response.js";
import {
  enforceAnonymousWriteRateLimit,
  type AnonymousWriteRateLimiter
} from "../../shared/http/anonymous-write-rate-limiter.js";
import { externalUserIdFromRequest } from "../../shared/http/external-user-id.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import {
  optionalMember
} from "../members/auth/member-auth.middleware.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import type { SermonDiscussionViewer } from "./sermon-discussion-guide.repository.js";
import type { SermonDiscussionGuideService } from "./sermon-discussion-guide.service.js";

export async function registerSermonDiscussionGuideRoutes(
  app: FastifyInstance,
  service: SermonDiscussionGuideService,
  memberAuthService: MemberAuthService,
  anonymousWriteRateLimiter?: AnonymousWriteRateLimiter
) {
  const memberPreHandler = optionalMember(memberAuthService);

  app.get("/v1/sermons/:sermonId/discussion-guide", async (request) => {
    const params = parseRequest(sermonParamsSchema, request.params);
    return ok(await service.getPublishedGuideForSermon(params.sermonId));
  });

  app.post(
    "/v1/sermon-discussion-guides/:guideId/responses",
    { preHandler: memberPreHandler },
    async (request, reply) => {
      await enforceAnonymousWriteRateLimit(
        request,
        reply,
        anonymousWriteRateLimiter,
        "sermon_discussion_response"
      );
      const params = parseRequest(guideParamsSchema, request.params);
      const body = parseRequest(
        sermonDiscussionResponseCreateRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.createResponse(
          params.guideId,
          viewerFromRequest(request),
          body
        )
      );
    }
  );
}

function viewerFromRequest(
  request: FastifyRequest
): SermonDiscussionViewer | null {
  if (request.member) {
    return {
      userType: "member",
      userId: request.member.id
    };
  }
  const externalUserId = externalUserIdFromRequest(request);
  if (!externalUserId) {
    return null;
  }
  return {
    userType: "external",
    userId: externalUserId
  };
}

const sermonParamsSchema = z.object({
  sermonId: z.string()
});

const guideParamsSchema = z.object({
  guideId: z.string()
});
