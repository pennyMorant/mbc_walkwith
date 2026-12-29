import {
  adminBibleVerseNoteHideRequestSchema,
  adminBibleVerseNoteListQuerySchema,
  bibleVerseNoteCreateRequestSchema,
  bibleVerseNoteListQuerySchema,
  bibleVerseNoteUpdateRequestSchema
} from "@mbc/api-contracts";
import type { AdminPermission } from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import {
  optionalMember
} from "../members/auth/member-auth.middleware.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import { listMeta, ok } from "../../shared/http/api-response.js";
import {
  enforceAnonymousWriteRateLimit,
  type AnonymousWriteRateLimiter
} from "../../shared/http/anonymous-write-rate-limiter.js";
import { externalUserIdFromRequest } from "../../shared/http/external-user-id.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { BibleVerseNoteAuthor } from "./bible-verse-note.repository.js";
import {
  BibleVerseNoteService,
  requireVerseNoteAuthor
} from "./bible-verse-note.service.js";

type PermissionPreHandler = (
  permission: AdminPermission
) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

// The service audits an admin's hide or restore in its transaction.
export async function registerBibleVerseNoteRoutes(
  app: FastifyInstance,
  service: BibleVerseNoteService,
  memberAuthService: MemberAuthService,
  permissionPreHandler: PermissionPreHandler,
  anonymousWriteRateLimiter?: AnonymousWriteRateLimiter
) {
  app.get(
    "/v1/bible/verse-notes",
    { preHandler: optionalMember(memberAuthService) },
    async (request) => {
      const query = parseRequest(bibleVerseNoteListQuerySchema, request.query);
      const viewer = verseNoteAuthorFromRequest(request);
      const page = await service.listPublished(query, viewer ?? undefined);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/bible/verse-notes",
    { preHandler: optionalMember(memberAuthService) },
    async (request, reply) => {
      await enforceAnonymousWriteRateLimit(
        request,
        reply,
        anonymousWriteRateLimiter,
        "bible_verse_note"
      );
      const body = parseRequest(
        bibleVerseNoteCreateRequestSchema,
        request.body
      );
      const author = requireVerseNoteAuthor(
        verseNoteAuthorFromRequest(request, body.externalDisplayName)
      );
      return ok(await service.create(body, author));
    }
  );

  app.patch(
    "/v1/bible/verse-notes/:noteId",
    { preHandler: optionalMember(memberAuthService) },
    async (request, reply) => {
      await enforceAnonymousWriteRateLimit(
        request,
        reply,
        anonymousWriteRateLimiter,
        "bible_verse_note"
      );
      const { noteId } = noteParams(request);
      const body = parseRequest(
        bibleVerseNoteUpdateRequestSchema,
        request.body
      );
      const author = requireVerseNoteAuthor(verseNoteAuthorFromRequest(request));
      return ok(await service.update(noteId, body, author));
    }
  );

  app.delete(
    "/v1/bible/verse-notes/:noteId",
    { preHandler: optionalMember(memberAuthService) },
    async (request, reply) => {
      await enforceAnonymousWriteRateLimit(
        request,
        reply,
        anonymousWriteRateLimiter,
        "bible_verse_note"
      );
      const { noteId } = noteParams(request);
      const author = requireVerseNoteAuthor(verseNoteAuthorFromRequest(request));
      return ok(await service.delete(noteId, author));
    }
  );

  app.get(
    "/v1/admin/bible/verse-notes",
    { preHandler: permissionPreHandler("bible_notes:read") },
    async (request) => {
      const query = parseRequest(
        adminBibleVerseNoteListQuerySchema,
        request.query
      );
      const page = await service.listAdmin(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.patch(
    "/v1/admin/bible/verse-notes/:noteId/hide",
    { preHandler: permissionPreHandler("bible_notes:moderate") },
    async (request) => {
      const { noteId } = noteParams(request);
      const body = parseRequest(
        adminBibleVerseNoteHideRequestSchema,
        request.body
      );
      return ok(
        await service.hide(noteId, body, request.adminUser?.id ?? null)
      );
    }
  );

  app.patch(
    "/v1/admin/bible/verse-notes/:noteId/restore",
    { preHandler: permissionPreHandler("bible_notes:moderate") },
    async (request) => {
      const { noteId } = noteParams(request);
      return ok(await service.restore(noteId, request.adminUser?.id ?? null));
    }
  );
}

function verseNoteAuthorFromRequest(
  request: FastifyRequest,
  externalDisplayName?: string
): BibleVerseNoteAuthor | null {
  if (request.member) {
    return {
      type: "member",
      memberUserId: request.member.id,
      displayName: request.member.displayName
    };
  }
  const externalUserId = externalUserIdFromRequest(request);
  if (!externalUserId) {
    return null;
  }
  return {
    type: "external",
    externalUserId,
    displayName: externalDisplayName?.trim() || "访客"
  };
}

function noteParams(request: FastifyRequest) {
  const params = request.params as { noteId?: string };
  return { noteId: params.noteId ?? "" };
}
