import type { FastifyReply, FastifyRequest } from "fastify";

import { appError } from "./app-error.js";
import { externalUserIdFromRequest } from "./external-user-id.js";
import {
  FixedWindowRateLimiter,
  applyRateLimitHeaders,
  type RateLimitDecision
} from "./rate-limiter.js";
import type { RateLimitStore } from "./rate_limit_store.js";

export type AnonymousWriteScope =
  | "bible_verse_note"
  | "reading_plan"
  | "sermon_progress"
  | "sermon_discussion_response"
  | "newcomer"
  | "giving_checkout"
  | "prayer_request";

export type AnonymousWriteRateLimiterOptions = {
  windowMs: number;
  /**
   * Per App installation (`x-external-user-id`), and per IP without one,
   * except for gifts on the website.
   */
  limit: number;
  /**
   * Shared ceiling for identified installations, and for gifts on the
   * website, behind one IP. Church Wi-Fi
   * and carrier NAT put many guests on one address, so this must stay well
   * above `limit`.
   */
  ipLimit: number;
  store: RateLimitStore;
};

export type AnonymousWriteDimension = "ip" | "external_user";

export class AnonymousWriteRateLimiter {
  private readonly unidentifiedIpLimiter: FixedWindowRateLimiter;
  private readonly sharedIpLimiter: FixedWindowRateLimiter;
  private readonly identityLimiter: FixedWindowRateLimiter;

  constructor(options: AnonymousWriteRateLimiterOptions) {
    this.unidentifiedIpLimiter = new FixedWindowRateLimiter({
      namespace: "anonymous_write:ip",
      windowMs: options.windowMs,
      limit: options.limit,
      store: options.store
    });
    this.sharedIpLimiter = new FixedWindowRateLimiter({
      namespace: "anonymous_write:shared_ip",
      windowMs: options.windowMs,
      limit: options.ipLimit,
      store: options.store
    });
    this.identityLimiter = new FixedWindowRateLimiter({
      namespace: "anonymous_write:installation",
      windowMs: options.windowMs,
      limit: options.limit,
      store: options.store
    });
  }

  async check(
    scope: AnonymousWriteScope,
    ipAddress: string,
    externalUserId: string | null,
    nowMs = Date.now()
  ): Promise<{ decision: RateLimitDecision; dimension: AnonymousWriteDimension }> {
    if (!externalUserId) {
      // The website gives without an installation id, and a congregation
      // giving at once shares the church's Wi-Fi address.
      const limiter =
        scope === "giving_checkout"
          ? this.sharedIpLimiter
          : this.unidentifiedIpLimiter;
      return {
        decision: await limiter.check(
          `${scope}:${ipAddress}`,
          nowMs
        ),
        dimension: "ip"
      };
    }
    const idDecision = await this.identityLimiter.check(
      `${scope}:${externalUserId}`,
      nowMs
    );
    if (!idDecision.allowed) {
      return { decision: idDecision, dimension: "external_user" };
    }
    const ipDecision = await this.sharedIpLimiter.check(
      `${scope}:${ipAddress}`,
      nowMs
    );
    if (!ipDecision.allowed) {
      return { decision: ipDecision, dimension: "ip" };
    }
    return idDecision.remaining <= ipDecision.remaining
      ? { decision: idDecision, dimension: "external_user" }
      : { decision: ipDecision, dimension: "ip" };
  }
}

export async function enforceAnonymousWriteRateLimit(
  request: FastifyRequest,
  reply: FastifyReply,
  limiter: AnonymousWriteRateLimiter | undefined,
  scope: AnonymousWriteScope
) {
  if (!limiter || request.member) {
    return;
  }
  const externalUserId = externalUserIdFromRequest(request);
  const result = await limiter.check(
    scope,
    request.ip ?? "unknown",
    externalUserId
  );
  applyRateLimitHeaders(reply, result.decision);
  if (!result.decision.allowed) {
    throw appError({
      code: "anonymous_write_rate_limit_exceeded",
      category: "rate_limited",
      sourceLayer: "surface",
      statusCode: 429,
      message: "Too many anonymous requests. Please retry later.",
      recoverable: true,
      retryable: true,
      evidence: {
        scope,
        dimension: result.dimension,
        ...result.decision
      },
      nextAction: "retry_later"
    });
  }
}
