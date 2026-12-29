import {
  givingCheckoutSessionRequestSchema,
  givingReceiptQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";

import { ok } from "../../shared/http/api-response.js";
import {
  enforceAnonymousWriteRateLimit,
  type AnonymousWriteRateLimiter
} from "../../shared/http/anonymous-write-rate-limiter.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { GivingCheckoutService } from "./giving_checkout.service.js";

/** The public site's giving page; no account is needed. */
export async function registerPublicGivingRoutes(
  app: FastifyInstance,
  service: GivingCheckoutService,
  anonymousWriteRateLimiter?: AnonymousWriteRateLimiter
) {
  app.get("/v1/public/giving", async () => ok(await service.getPublicGiving()));

  app.post("/v1/public/giving/checkout-sessions", async (request, reply) => {
    await enforceAnonymousWriteRateLimit(
      request,
      reply,
      anonymousWriteRateLimiter,
      "giving_checkout"
    );
    const body = parseRequest(givingCheckoutSessionRequestSchema, request.body);
    return ok(await service.createCheckoutSession(body));
  });

  // The session id is a key, so it is in the query, which is never logged.
  app.get("/v1/public/giving/receipt", async (request, reply) => {
    const { session } = parseRequest(givingReceiptQuerySchema, request.query);
    reply.header("cache-control", "no-store");
    return ok(await service.getReceipt(session));
  });
}
