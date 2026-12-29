import {
  type AdminPermission,
  directoryAccountLinkRequestSchema,
  directoryHouseholdDeleteQuerySchema,
  directoryHouseholdSaveRequestSchema,
  directoryImportPreviewRequestSchema,
  directoryImportRequestSchema,
  directoryPhotoMaxBytes,
  directoryPhotoQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import { directoryPhotoInvalid } from "../../church-directory/church_directory_errors.js";
import {
  directoryPhotoParamsSchema,
  sendDirectoryPhoto
} from "../../church-directory/church_directory.routes.js";
import type { ChurchDirectoryService } from "../../church-directory/church_directory.service.js";

type PermissionPreHandler = (
  permission: AdminPermission
) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

const householdParamsSchema = z.object({ householdId: z.string().uuid() });
const personParamsSchema = z.object({ personId: z.string().uuid() });
/** A list of characters outside ASCII is several times its length as JSON. */
const importBodyLimit = 3 * 1024 * 1024;

/** Co-workers keep the church directory. The service audits every change. */
export async function registerAdminChurchDirectoryRoutes(
  app: FastifyInstance,
  service: ChurchDirectoryService,
  permission: PermissionPreHandler
) {
  const manage = { preHandler: permission("directory:manage") };

  app.get(
    "/v1/admin/directory",
    { preHandler: permission("directory:read") },
    async (_request, reply) => {
      reply.header("Cache-Control", "no-store");
      return ok(await service.overview());
    }
  );

  app.get(
    "/v1/admin/directory/photos/:photoId",
    { preHandler: permission("directory:read") },
    async (request, reply) => {
      const { photoId } = parseRequest(
        directoryPhotoParamsSchema,
        request.params
      );
      return sendDirectoryPhoto(reply, await service.readPhoto(photoId));
    }
  );

  app.put(
    "/v1/admin/directory/households/:householdId",
    manage,
    async (request) =>
      ok(
        await service.save(
          householdIdOf(request),
          parseRequest(directoryHouseholdSaveRequestSchema, request.body),
          actorOf(request)
        )
      )
  );

  app.delete(
    "/v1/admin/directory/households/:householdId",
    manage,
    async (request) => {
      const { expectedRevision } = parseRequest(
        directoryHouseholdDeleteQuerySchema,
        request.query
      );
      return ok(
        await service.remove(
          householdIdOf(request),
          expectedRevision,
          actorOf(request)
        )
      );
    }
  );

  app.post(
    "/v1/admin/directory/households/:householdId/photo",
    { onRequest: manage.preHandler, bodyLimit: directoryPhotoMaxBytes },
    async (request) => {
      if (!Buffer.isBuffer(request.body)) throw directoryPhotoInvalid();
      return ok(
        await service.savePhoto(
          photoOwnerOf(request),
          {
            mimeType: request.headers["content-type"] ?? "",
            buffer: request.body
          },
          actorOf(request)
        )
      );
    }
  );

  app.delete(
    "/v1/admin/directory/households/:householdId/photo",
    manage,
    async (request) =>
      ok(await service.removePhoto(photoOwnerOf(request), actorOf(request)))
  );

  app.put(
    "/v1/admin/directory/people/:personId/account",
    manage,
    async (request) => {
      const { personId } = parseRequest(personParamsSchema, request.params);
      const { memberId } = parseRequest(
        directoryAccountLinkRequestSchema,
        request.body
      );
      return ok(await service.link(personId, memberId, actorOf(request)));
    }
  );

  app.post(
    "/v1/admin/directory/import/preview",
    { onRequest: manage.preHandler, bodyLimit: importBodyLimit },
    async (request) => {
      const { csv } = parseRequest(
        directoryImportPreviewRequestSchema,
        request.body
      );
      return ok(await service.previewImport(csv));
    }
  );

  app.post(
    "/v1/admin/directory/import",
    { onRequest: manage.preHandler, bodyLimit: importBodyLimit },
    async (request) =>
      ok(
        await service.importHouseholds(
          parseRequest(directoryImportRequestSchema, request.body),
          actorOf(request)
        )
      )
  );
}

function householdIdOf(request: FastifyRequest) {
  return parseRequest(householdParamsSchema, request.params).householdId;
}

function photoOwnerOf(request: FastifyRequest) {
  const { personId } = parseRequest(directoryPhotoQuerySchema, request.query);
  return { householdId: householdIdOf(request), personId: personId ?? null };
}

function actorOf(request: FastifyRequest) {
  return request.adminUser?.id ?? null;
}
