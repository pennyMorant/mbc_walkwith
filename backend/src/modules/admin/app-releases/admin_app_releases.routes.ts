import type { AdminPermission } from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { ok } from "../../../shared/http/api-response.js";
import type { AndroidAppService } from "../../app-releases/android_app.service.js";
import { androidAppFileInvalid } from "../../app-releases/android_app_errors.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

const androidAppMaxBytes = 250 * 1024 * 1024;

export async function registerAdminAppReleaseRoutes(
  app: FastifyInstance,
  service: AndroidAppService,
  permissionPreHandler: PermissionPreHandler
) {
  // What a browser calls the file; some name no type and send octets.
  app.addContentTypeParser(
    "application/vnd.android.package-archive",
    { parseAs: "buffer" },
    (_request, body, done) => done(null, body)
  );

  app.get(
    "/v1/admin/android-test-app",
    { preHandler: permissionPreHandler("settings:read") },
    async () => ok({ release: await service.current() })
  );

  app.post(
    "/v1/admin/android-test-app",
    {
      bodyLimit: androidAppMaxBytes,
      // Before the body is read: a stranger must not fill the memory.
      onRequest: permissionPreHandler("settings:update")
    },
    async (request) => {
      const name = fileName(request.headers["x-file-name"]);
      if (!Buffer.isBuffer(request.body)) {
        throw androidAppFileInvalid(name);
      }
      const release = await service.publish(
        { name, content: request.body },
        request.adminUser?.id ?? null
      );
      return ok({ release });
    }
  );

  app.delete(
    "/v1/admin/android-test-app",
    { preHandler: permissionPreHandler("settings:update") },
    async (request) => {
      await service.withdraw(request.adminUser?.id ?? null);
      return ok({ release: null });
    }
  );
}

function fileName(header: string | string[] | undefined) {
  const value = Array.isArray(header) ? header[0] : header;
  try {
    return decodeURIComponent(value ?? "");
  } catch {
    return value ?? "";
  }
}
