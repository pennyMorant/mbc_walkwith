import {
  eventCheckInCodeCheckInRequestSchema,
  eventRegistrationMemberUpdateRequestSchema,
  eventRegistrationRequestSchema,
  lifeLatestBulletinQuerySchema,
  lifePostListQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import { requireMember } from "../members/auth/member-auth.middleware.js";
import { lifePostNotFound } from "./life-post-errors.js";
import type { LifePostService } from "./life-post.service.js";
import { contentLocaleFromHeader } from "../content-localization/content_locale.js";
import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";

export async function registerLifeRoutes(
  app: FastifyInstance,
  service: LifePostService,
  memberAuthService: MemberAuthService,
  contentLocalizationService: ContentLocalizationService
) {
  // Member registration intents audit themselves inside the registration
  // lock (LifeEventRegistrationService, LifeEventAttendanceService), so a
  // change and its audit commit together.
  const memberPreHandler = requireMember(memberAuthService);

  app.get("/v1/life/posts", async (request) => {
    const query = parseRequest(lifePostListQuerySchema, request.query);
    const posts = await service.listPublic({
      ...query,
      visibility: "public",
      status: "published"
    });
    return ok(await localizePosts(posts, contentLocaleFromHeader(request.headers["accept-language"]), service, contentLocalizationService));
  });

  app.get("/v1/life/bulletin/latest", async (request) => {
    const query = parseRequest(lifeLatestBulletinQuerySchema, request.query);
    const post = await service.latestBulletinPublic(query);
    return ok(
      post
        ? await localizePost(
            post,
            contentLocaleFromHeader(request.headers["accept-language"]),
            service,
            contentLocalizationService
          )
        : null
    );
  });

  app.get("/v1/life/posts/:postId", async (request, reply) => {
    const params = parseRequest(postParamsSchema, request.params);
    const post = await service.getByIdForMember(params.postId);
    if (!post || post.visibility !== "public" || post.status !== "published") {
      throw lifePostNotFound(params.postId);
    }
    return ok(await localizePost(post, contentLocaleFromHeader(request.headers["accept-language"]), service, contentLocalizationService));
  });

  app.get(
    "/v1/member/life/posts",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(lifePostListQuerySchema, request.query);
      return ok(await localizePosts(await service.listForMember(query, request.member!.id), contentLocaleFromHeader(request.headers["accept-language"]), service, contentLocalizationService));
    }
  );

  app.get(
    "/v1/member/life/bulletin/latest",
    { preHandler: memberPreHandler },
    async (request) => {
      const query = parseRequest(lifeLatestBulletinQuerySchema, request.query);
      const post = await service.latestBulletinForMember(
        query,
        request.member!.id
      );
      return ok(
        post
          ? await localizePost(
              post,
              contentLocaleFromHeader(request.headers["accept-language"]),
              service,
              contentLocalizationService
            )
          : null
      );
    }
  );

  app.get(
    "/v1/member/life/posts/:postId",
    { preHandler: memberPreHandler },
    async (request, reply) => {
      const params = parseRequest(postParamsSchema, request.params);
      const post = await service.getByIdForMemberWithRegistration(
        params.postId,
        request.member!.id
      );
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      return ok(await localizePost(post, contentLocaleFromHeader(request.headers["accept-language"]), service, contentLocalizationService));
    }
  );

  app.post(
    "/v1/member/life/posts/:postId/read",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      const post = await service.markReadForMember(
        params.postId,
        request.member!.id
      );
      if (!post) {
        throw lifePostNotFound(params.postId);
      }
      return ok(await localizeAnswer(request, post));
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
        await localizeAnswer(
          request,
          await service.registerForEvent(params.postId, request.member!, body)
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
        await localizeAnswer(
          request,
          await service.cancelEventRegistration(
            params.postId,
            request.member!.id
          )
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
        await localizeAnswer(
          request,
          await service.updateEventRegistrationForMember(
            params.postId,
            request.member!.id,
            body
          )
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
      const { post, registration } =
        await service.checkInEventRegistrationWithCode(
          body.code,
          request.member!.id
        );
      return ok({ post: await localizeAnswer(request, post), registration });
    }
  );

  app.post(
    "/v1/member/life/posts/:postId/registration/check-in",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(postParamsSchema, request.params);
      // The post as this check-in left it (see LifeEventAttendanceService).
      return ok(
        await localizeAnswer(
          request,
          await service.checkInEventRegistrationForMember(
            params.postId,
            request.member!.id
          )
        )
      );
    }
  );

  // A member action answers with the post as it left it, which the App shows
  // in place of the one it read: in the request's content locale, as reads.
  function localizeAnswer<T extends { id: string }>(
    request: FastifyRequest,
    post: T
  ) {
    return localizePost(
      post,
      contentLocaleFromHeader(request.headers["accept-language"]),
      service,
      contentLocalizationService
    );
  }
}

const postParamsSchema = z.object({
  postId: z.string()
});

async function localizePosts<T extends { id: string }>(posts: T[], locale: import("@mbc/api-contracts").ContentLocale, service: LifePostService, localizations: ContentLocalizationService) {
  return Promise.all(posts.map((post) => localizePost(post, locale, service, localizations)));
}

async function localizePost<T extends { id: string }>(post: T, locale: import("@mbc/api-contracts").ContentLocale, service: LifePostService, localizations: ContentLocalizationService) {
  const source = await service.getById(post.id);
  return source ? localizations.project("life_post", post.id, locale, source.revision, post, ["title", "body", "meta", "ctaLabel"]) : post;
}
