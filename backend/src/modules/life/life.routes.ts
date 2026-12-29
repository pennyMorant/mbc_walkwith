import {
  eventCheckInCodeCheckInRequestSchema,
  eventRegistrationMemberUpdateRequestSchema,
  eventRegistrationRequestSchema,
  lifeLatestBulletinQuerySchema,
  lifePostListQuerySchema,
  memberEventRegistrationListQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import { requireMember } from "../members/auth/member-auth.middleware.js";
import { lifePostNotFound } from "./life-post-errors.js";
import type { LifePostService } from "./life-post.service.js";
import { contentLocaleFromHeader } from "../content-localization/content_locale.js";

/**
 * Reads and member answers come in the request's content locale; the
 * service translates each post with the revision it read (LifePostService).
 * A member action answers with the post as it left it, which the App shows
 * in place of the one it read.
 */
export async function registerLifeRoutes(
  app: FastifyInstance,
  service: LifePostService,
  memberAuthService: MemberAuthService
) {
  // Member registration intents audit themselves inside the registration
  // lock (LifeEventRegistrationService, LifeEventAttendanceService), so a
  // change and its audit commit together.
  const memberPreHandler = requireMember(memberAuthService);

  app.get("/v1/life/posts", async (request) => {
    const query = parseRequest(lifePostListQuerySchema, request.query);
    const page = await service.listPublic(
      { ...query, visibility: "public", status: "published" },
      requestLocale(request)
    );
    return ok(page, listMeta(query.limit, page.nextCursor));
  });

  app.get("/v1/life/bulletin/latest", async (request) => {
    const query = parseRequest(lifeLatestBulletinQuerySchema, request.query);
    return ok(await service.latestBulletinPublic(query, requestLocale(request)));
  });

  app.get("/v1/life/posts/:postId", async (request) => {
    const params = parseRequest(postParamsSchema, request.params);
    const post = await service.getByIdForMember(
      params.postId,
      requestLocale(request)
    );
    if (!post || post.visibility !== "public" || post.status !== "published") {
      throw lifePostNotFound(params.postId);
    }
    return ok(post);
  });

  app.get(
    "/v1/member/life/posts",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(lifePostListQuerySchema, request.query);
      const page = await service.listForMember(
        query,
        request.member!.id,
        requestLocale(request)
      );
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/member/life/bulletin/latest",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(lifeLatestBulletinQuerySchema, request.query);
      return ok(
        await service.latestBulletinForMember(
          query,
          request.member!.id,
          requestLocale(request)
        )
      );
    }
  );

  app.get(
    "/v1/member/life/posts/:postId",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const post = await service.getByIdForMemberWithRegistration(
        params.postId,
        request.member!.id,
        requestLocale(request)
      );
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      return ok(post);
    }
  );

  // The member's own registrations, so the App does not read every post to
  // find them; each item is the post as the member reads it.
  app.get(
    "/v1/me/event-registrations",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(
        memberEventRegistrationListQuerySchema,
        request.query
      );
      const page = await service.listEventRegistrationsForMember(
        request.member!.id,
        query,
        requestLocale(request)
      );
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/member/life/posts/:postId/read",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const post = await service.markReadForMember(
        params.postId,
        request.member!.id,
        requestLocale(request)
      );
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      return ok(post);
    }
  );

  app.post(
    "/v1/member/life/posts/:postId/register",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const body = parseRequest(
        eventRegistrationRequestSchema,
        request.body ?? {}
      );
      // The post as this intent left it (see LifeEventRegistrationService).
      return ok(
        await service.registerForEvent(
          params.postId,
          request.member!,
          body,
          requestLocale(request)
        )
      );
    }
  );

  app.post(
    "/v1/member/life/posts/:postId/registration/cancel",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      // Nothing active to cancel (a repeated cancel) is not an error: the
      // answer is the current state.
      return ok(
        await service.cancelEventRegistration(
          params.postId,
          request.member!.id,
          requestLocale(request)
        )
      );
    }
  );

  app.patch(
    "/v1/member/life/posts/:postId/registration",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const body = parseRequest(
        eventRegistrationMemberUpdateRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.updateEventRegistrationForMember(
          params.postId,
          request.member!.id,
          body,
          requestLocale(request)
        )
      );
    }
  );

  app.post(
    "/v1/member/life/check-in-code",
    { preHandler: memberPreHandler },
    async (request) => {
      const body = parseRequest(
        eventCheckInCodeCheckInRequestSchema,
        request.body ?? {}
      );
      return ok(
        await service.checkInEventRegistrationWithCode(
          body.code,
          request.member!.id,
          requestLocale(request)
        )
      );
    }
  );

  app.post(
    "/v1/member/life/posts/:postId/registration/check-in",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      // The post as this check-in left it (see LifeEventAttendanceService).
      return ok(
        await service.checkInEventRegistrationForMember(
          params.postId,
          request.member!.id,
          requestLocale(request)
        )
      );
    }
  );
}

const postParamsSchema = z.object({
  postId: z.string()
});

function requestLocale(request: FastifyRequest) {
  return contentLocaleFromHeader(request.headers["accept-language"]);
}
