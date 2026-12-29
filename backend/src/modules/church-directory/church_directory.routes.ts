import { myDirectoryPrivacyRequestSchema } from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";

import { ok } from "../../shared/http/api-response.js";
import { applyRateLimitHeaders } from "../../shared/http/rate-limiter.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import { requireMember } from "../members/auth/member-auth.middleware.js";
import { directoryViewLimitExceeded } from "./church_directory_errors.js";
import type { ChurchDirectoryService } from "./church_directory.service.js";

const householdParamsSchema = z.object({ householdId: z.string().uuid() });
export const directoryPhotoParamsSchema = z.object({
  photoId: z.string().uuid()
});

/** The church directory as members read it; guests have no part in it. */
export async function registerChurchDirectoryRoutes(
  app: FastifyInstance,
  service: ChurchDirectoryService,
  memberAuthService: MemberAuthService
) {
  const preHandler = requireMember(memberAuthService);

  app.get("/v1/directory", { preHandler }, async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    return ok(await service.forMembers());
  });

  app.get(
    "/v1/directory/households/:householdId",
    { preHandler },
    async (request, reply) => {
      const { householdId } = parseRequest(
        householdParamsSchema,
        request.params
      );
      const decision = await service.countView(request.member!.id);
      applyRateLimitHeaders(reply, decision);
      if (!decision.allowed) throw directoryViewLimitExceeded(decision);
      reply.header("Cache-Control", "no-store");
      return ok(await service.openForMember(householdId));
    }
  );

  app.get(
    "/v1/directory/photos/:photoId",
    { preHandler },
    async (request, reply) => {
      const { photoId } = parseRequest(
        directoryPhotoParamsSchema,
        request.params
      );
      return sendDirectoryPhoto(
        reply,
        await service.readPhotoForMember(photoId)
      );
    }
  );

  app.get("/v1/me/directory", { preHandler }, async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    return ok(await service.ownEntry(request.member!.id));
  });

  app.patch("/v1/me/directory", { preHandler }, async (request) =>
    ok(
      await service.saveOwnPrivacy(
        request.member!.id,
        parseRequest(myDirectoryPrivacyRequestSchema, request.body)
      )
    )
  );
}

/** Never kept on the way: who may see a photo can change at any time. */
export function sendDirectoryPhoto(
  reply: FastifyReply,
  photo: Awaited<ReturnType<ChurchDirectoryService["readPhoto"]>>
) {
  reply.header("Content-Type", photo.mimeType);
  reply.header("Content-Length", String(photo.sizeBytes));
  reply.header("Cache-Control", "no-store");
  return reply.send(photo.stream);
}
