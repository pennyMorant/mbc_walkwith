import {
  type AdminPermission,
  mediaAssetListQuerySchema,
  mediaAssetUpdateRequestSchema,
  mediaAssetUploadMetadataSchema,
  mediaCleanupListQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import {
  mediaCleanupNotFound,
  mediaUploadBodyInvalid
} from "../../media/media.errors.js";
import type { MediaService } from "../../media/media.service.js";
import type { MediaCleanupService } from "../../media/media_cleanup.service.js";
import type { MediaUsageService } from "../../media/media_usage.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

export async function registerAdminMediaRoutes(
  app: FastifyInstance,
  service: MediaService,
  cleanupService: MediaCleanupService,
  usageService: MediaUsageService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/media",
    { preHandler: permissionPreHandler("media:read") },
    async (request) => {
      const query = parseRequest(mediaAssetListQuerySchema, request.query);
      const page = await service.list(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/admin/media/:mediaId/usages",
    { preHandler: permissionPreHandler("media:read") },
    async (request) => {
      const { mediaId } = parseRequest(mediaParamsSchema, request.params);
      await service.getById(mediaId);
      return ok({ items: await usageService.list(mediaId) });
    }
  );

  app.get(
    "/v1/admin/media/cleanup-tasks",
    { preHandler: permissionPreHandler("media:read") },
    async (request) => {
      const query = parseRequest(mediaCleanupListQuerySchema, request.query);
      const page = await cleanupService.list(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/media/cleanup-tasks/:cleanupTaskId/retry",
    { preHandler: permissionPreHandler("media:manage") },
    async (request) => {
      const { cleanupTaskId } = parseRequest(
        cleanupParamsSchema,
        request.params
      );
      const task = await cleanupService.retry(
        cleanupTaskId,
        request.adminUser?.id ?? null
      );
      if (!task) throw mediaCleanupNotFound(cleanupTaskId);
      return ok(task);
    }
  );

  app.post(
    "/v1/admin/media/images",
    {
      bodyLimit: 12 * 1024 * 1024,
      // Before the body is read: a stranger must not fill the memory.
      onRequest: permissionPreHandler("media:manage")
    },
    async (request) => {
      if (!Buffer.isBuffer(request.body)) {
        throw mediaUploadBodyInvalid();
      }
      const metadata = parseRequest(
        mediaAssetUploadMetadataSchema,
        request.query
      );
      const asset = await service.uploadImage(
        {
          ...metadata,
          kind: "image",
          buffer: request.body,
          fileName: decodeFileNameHeader(
            headerValue(request.headers["x-file-name"])
          ),
          mimeType:
            headerValue(request.headers["content-type"]) ??
            "application/octet-stream"
        },
        request.adminUser?.id ?? null
      );
      return ok(asset);
    }
  );

  app.patch(
    "/v1/admin/media/:mediaId",
    { preHandler: permissionPreHandler("media:manage") },
    async (request) => {
      const { mediaId } = parseRequest(mediaParamsSchema, request.params);
      const input = parseRequest(mediaAssetUpdateRequestSchema, request.body);
      const asset = await service.update(
        mediaId,
        input,
        request.adminUser?.id ?? null
      );
      return ok(asset);
    }
  );
}

const mediaParamsSchema = z.object({ mediaId: z.string().uuid() });
const cleanupParamsSchema = z.object({ cleanupTaskId: z.string().uuid() });

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function decodeFileNameHeader(value: string | undefined): string {
  if (!value) {
    return "image";
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
