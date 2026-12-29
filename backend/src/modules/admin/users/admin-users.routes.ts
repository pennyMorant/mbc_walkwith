import {
  type AdminPermission,
  adminCreateUserRequestSchema,
  adminResetPasswordRequestSchema,
  adminUpdateUserRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AdminAuthService } from "../auth/admin-auth.service.js";
import type { AdminRegistrationService } from "../auth/admin_registration.service.js";
import { adminUserNotFound } from "./admin-user-errors.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

export async function registerAdminUserRoutes(
  app: FastifyInstance,
  authService: AdminAuthService,
  registrationService: AdminRegistrationService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/users",
    { preHandler: permissionPreHandler("users:read") },
    async () => {
      return ok(await authService.listUsers());
    }
  );

  app.post(
    "/v1/admin/users",
    { preHandler: permissionPreHandler("users:manage") },
    async (request) => {
      const body = parseRequest(adminCreateUserRequestSchema, request.body);
      return ok(await authService.createUser(body, request.adminUser?.id ?? null));
    }
  );

  app.patch(
    "/v1/admin/users/:adminUserId",
    { preHandler: permissionPreHandler("users:manage") },
    async (request) => {
      const params = parseRequest(adminUserParamsSchema, request.params);
      const body = parseRequest(adminUpdateUserRequestSchema, request.body);
      const user = await authService.updateUser(
        params.adminUserId,
        body,
        request.adminUser?.id ?? null
      );
      if (!user) {
        throw adminUserNotFound(params.adminUserId);
      }
      return ok(user);
    }
  );

  app.delete(
    "/v1/admin/users/:adminUserId",
    { preHandler: permissionPreHandler("users:manage") },
    async (request) => {
      const params = parseRequest(adminUserParamsSchema, request.params);
      await registrationService.reject(
        params.adminUserId,
        request.adminUser?.id ?? null
      );
      return ok({ accepted: true as const });
    }
  );

  app.post(
    "/v1/admin/users/:adminUserId/reset-password",
    { preHandler: permissionPreHandler("users:manage") },
    async (request) => {
      const params = parseRequest(adminUserParamsSchema, request.params);
      const body = parseRequest(adminResetPasswordRequestSchema, request.body);
      const user = await authService.resetPassword(
        params.adminUserId,
        body.password,
        request.adminUser?.id ?? null
      );
      if (!user) {
        throw adminUserNotFound(params.adminUserId);
      }
      return ok(user);
    }
  );
}

const adminUserParamsSchema = z.object({
  adminUserId: z.string()
});
