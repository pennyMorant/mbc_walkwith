import { adminRegisterRequestSchema } from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import { ok } from "../../../shared/http/api-response.js";
import { mostRestrictiveRateLimitCheck } from "../../../shared/http/rate-limiter.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import {
  enforceAdminAuthRateLimit,
  type AdminAuthRateLimiter
} from "./admin_auth_rate_limiter.js";
import type { AdminRegistrationService } from "./admin_registration.service.js";

/** Open to people without an account; what they send waits for an owner. */
export async function registerAdminRegistrationRoutes(
  app: FastifyInstance,
  registrationService: AdminRegistrationService,
  rateLimiter: AdminAuthRateLimiter
) {
  app.get("/v1/admin/auth/registration", async () =>
    ok({ open: await registrationService.isOpen() })
  );

  app.post("/v1/admin/auth/register", async (request, reply) => {
    const ipCheck = await rateLimiter.checkIp(
      "register",
      request.ip ?? "unknown"
    );
    enforceAdminAuthRateLimit(reply, ipCheck, "register");
    const body = parseRequest(adminRegisterRequestSchema, request.body);
    enforceAdminAuthRateLimit(
      reply,
      mostRestrictiveRateLimitCheck(
        ipCheck,
        await rateLimiter.checkAccount("register", body.email)
      ),
      "register"
    );
    const registrationCode = await registrationService.register(body);
    return ok({ accepted: true as const, registrationCode });
  });
}
