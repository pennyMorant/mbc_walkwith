import {
  adminChangePasswordRequestSchema,
  adminLoginRequestSchema,
  adminLogoutRequestSchema,
  adminRefreshTokenRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { ok } from "../../../shared/http/api-response.js";
import { mostRestrictiveRateLimitCheck } from "../../../shared/http/rate-limiter.js";
import { loggableError } from "../../../shared/db/database_error_log.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { AuditService } from "../../audit/audit.service.js";
import {
  permissionsForUser,
  type AdminAuthService
} from "./admin-auth.service.js";
import { adminRefreshTokenRequired } from "./admin-auth-errors.js";
import { requireAdmin } from "./admin-auth.middleware.js";
import {
  enforceAdminAuthRateLimit,
  type AdminAuthRateLimiter
} from "./admin_auth_rate_limiter.js";

const refreshCookieName = "mbc_admin_refresh_token";

export async function registerAdminAuthRoutes(
  app: FastifyInstance,
  authService: AdminAuthService,
  auditService: AuditService,
  rateLimiter: AdminAuthRateLimiter
) {
  const adminPreHandler = requireAdmin(authService);

  app.post("/v1/admin/auth/login", async (request, reply) => {
    const context = tokenContext(request);
    const ipKey = context.ipAddress ?? "unknown";
    const ipCheck = await rateLimiter.checkIp("login", ipKey);
    if (!ipCheck.decision.allowed) {
      await recordAdminAuthAudit(request, auditService, "admin.auth.login_rate_limited", {
        dimension: ipCheck.dimension,
        ipAddress: context.ipAddress,
        retryAfterSeconds: ipCheck.decision.retryAfterSeconds
      });
      enforceAdminAuthRateLimit(reply, ipCheck, "login");
    }

    const body = parseRequest(adminLoginRequestSchema, request.body);
    const accountCheck = await rateLimiter.checkAccount("login", body.email);
    if (!accountCheck.decision.allowed) {
      await recordAdminAuthAudit(request, auditService, "admin.auth.login_rate_limited", {
        dimension: accountCheck.dimension,
        maskedEmail: maskEmail(body.email),
        ipAddress: context.ipAddress,
        retryAfterSeconds: accountCheck.decision.retryAfterSeconds
      });
    }
    enforceAdminAuthRateLimit(
      reply,
      mostRestrictiveRateLimitCheck(ipCheck, accountCheck),
      "login"
    );

    try {
      const session = await authService.login(body, context);
      await rateLimiter.resetAccount("login", body.email);
      setRefreshCookie(reply, session.refreshToken, authService.isProduction);
      return ok(session);
    } catch (error) {
      await recordAdminAuthAudit(request, auditService, "admin.auth.login_failed", {
        maskedEmail: maskEmail(body.email),
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        code: errorCode(error)
      });
      throw error;
    }
  });

  app.post("/v1/admin/auth/refresh", async (request, reply) => {
    const context = tokenContext(request);
    const ipCheck = await rateLimiter.checkIp(
      "refresh",
      context.ipAddress ?? "unknown"
    );
    enforceAdminAuthRateLimit(reply, ipCheck, "refresh");

    const body = parseRequest(
      adminRefreshTokenRequestSchema.partial(),
      request.body ?? {}
    );
    const refreshToken = body.refreshToken ?? readRefreshCookie(request);
    if (!refreshToken) {
      throw adminRefreshTokenRequired();
    }
    const session = await authService.refresh(refreshToken, context);
    setRefreshCookie(reply, session.refreshToken, authService.isProduction);
    return ok(session);
  });

  app.post("/v1/admin/auth/logout", async (request, reply) => {
    const body = parseRequest(adminLogoutRequestSchema, request.body ?? {});
    await authService.logout(body.refreshToken ?? readRefreshCookie(request));
    clearRefreshCookie(reply, authService.isProduction);

    const header = request.headers.authorization;
    const [scheme, rawToken] =
      typeof header === "string" ? header.split(" ") : [];
    const token =
      scheme?.toLowerCase() === "bearer" && rawToken ? rawToken : null;
    if (token) {
      try {
        const verified = await authService.verifyAccessToken(token);
        await authService.revokeAccessToken(
          verified.tokenId,
          verified.user.id,
          verified.expiresAt,
          "logout"
        );
      } catch {
        // Refresh token revocation above is the important logout action.
      }
    }

    return ok({ accepted: true });
  });

  app.get(
    "/v1/admin/auth/me",
    { preHandler: adminPreHandler },
    async (request) => {
      return ok({
        user: request.adminUser!,
        permissions: permissionsForUser(request.adminUser!)
      });
    }
  );

  app.post(
    "/v1/admin/auth/change-password",
    { preHandler: adminPreHandler },
    async (request, reply) => {
      const body = parseRequest(adminChangePasswordRequestSchema, request.body);
      const user = await authService.changePassword(
        request.adminUser!.id,
        body.currentPassword,
        body.newPassword
      );
      clearRefreshCookie(reply, authService.isProduction);
      return ok({ user, permissions: permissionsForUser(user) });
    }
  );
}

function tokenContext(request: FastifyRequest) {
  return {
    ipAddress: request.ip ?? null,
    userAgent:
      typeof request.headers["user-agent"] === "string"
        ? request.headers["user-agent"]
        : null
  };
}

function setRefreshCookie(
  reply: FastifyReply,
  refreshToken: string,
  secure: boolean
) {
  reply.header(
    "set-cookie",
    serializeCookie(refreshCookieName, refreshToken, {
      httpOnly: true,
      maxAgeSeconds: 60 * 60 * 24 * 30,
      sameSite: "Lax",
      secure,
      path: "/v1/admin/auth"
    })
  );
}

function clearRefreshCookie(reply: FastifyReply, secure: boolean) {
  reply.header(
    "set-cookie",
    serializeCookie(refreshCookieName, "", {
      httpOnly: true,
      maxAgeSeconds: 0,
      sameSite: "Lax",
      secure,
      path: "/v1/admin/auth"
    })
  );
}

function readRefreshCookie(request: FastifyRequest): string | undefined {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) {
    return undefined;
  }
  const cookies = cookieHeader.split(";").map((part) => part.trim());
  const match = cookies.find((cookie) =>
    cookie.startsWith(`${refreshCookieName}=`)
  );
  if (!match) {
    return undefined;
  }
  try {
    return decodeURIComponent(match.slice(refreshCookieName.length + 1));
  } catch {
    // A cookie we did not write is no session.
    return undefined;
  }
}

function serializeCookie(
  name: string,
  value: string,
  options: {
    httpOnly: boolean;
    maxAgeSeconds: number;
    sameSite: "Lax" | "Strict" | "None";
    secure: boolean;
    path: string;
  }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Max-Age=${options.maxAgeSeconds}`,
    `Path=${options.path}`,
    `SameSite=${options.sameSite}`
  ];
  if (options.httpOnly) {
    parts.push("HttpOnly");
  }
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

async function recordAdminAuthAudit(
  request: FastifyRequest,
  auditService: AuditService,
  action: "admin.auth.login_failed" | "admin.auth.login_rate_limited",
  details: Record<string, unknown>
) {
  try {
    await auditService.record({
      actorUserId: null,
      action,
      resourceType: "admin_auth",
      resourceId: "login",
      afterJson: details
    });
  } catch (auditError) {
    request.log.warn(
      { err: loggableError(auditError), action },
      "admin auth audit failed"
    );
  }
}

function maskEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const [localPart = "", domain = ""] = normalized.split("@");
  const visiblePrefix = localPart.slice(0, 1);
  const maskedLocal = localPart.length <= 1 ? "*" : `${visiblePrefix}***`;
  return domain ? `${maskedLocal}@${domain}` : maskedLocal;
}

function errorCode(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return "unknown";
}
