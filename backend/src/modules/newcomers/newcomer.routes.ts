import { newcomerCreateRequestSchema } from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import { ok } from "../../shared/http/api-response.js";
import {
  enforceAnonymousWriteRateLimit,
  type AnonymousWriteRateLimiter
} from "../../shared/http/anonymous-write-rate-limiter.js";
import { externalUserIdFromRequest } from "../../shared/http/external-user-id.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import { newcomerExternalIdentityConflict } from "./newcomer-errors.js";
import type { NewcomerService } from "./newcomer.service.js";

export async function registerNewcomerRoutes(
  app: FastifyInstance,
  service: NewcomerService,
  anonymousWriteRateLimiter?: AnonymousWriteRateLimiter
) {
  app.post("/v1/newcomers", async (request, reply) => {
    await enforceAnonymousWriteRateLimit(
      request,
      reply,
      anonymousWriteRateLimiter,
      "newcomer"
    );
    const input = (request.body ?? {}) as Record<string, unknown>;
    const headerExternalUserId = externalUserIdFromRequest(request);
    const bodyExternalUserId = stringValue(input.externalUserId);
    if (
      headerExternalUserId &&
      bodyExternalUserId &&
      headerExternalUserId !== bodyExternalUserId
    ) {
      throw newcomerExternalIdentityConflict();
    }
    const body = parseRequest(newcomerCreateRequestSchema, {
      ...input,
      ...(headerExternalUserId
        ? { externalUserId: headerExternalUserId }
        : {})
    });
    // The service audits the submission in its transaction.
    return ok(await service.create(body));
  });
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" ? value.trim() : null;
}
