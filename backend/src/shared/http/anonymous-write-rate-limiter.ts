import type { FastifyReply, FastifyRequest } from "fastify";

import { appError } from "./app-error.js";
import { externalUserIdFromRequest } from "./external-user-id.js";
import {
  BoundedFixedWindowRateLimiter,
  applyRateLimitHeaders,
  type RateLimitDecision
} from "./rate-limiter.js";

export type AnonymousWriteScope =
  | "bible_verse_note"
  | "reading_plan"
  | "sermon_progress"
  | "sermon_discussion_response"
  | "newcomer";

export type AnonymousWriteRateLimiterOptions = {
  windowMs: number;
  /** Per App installation (`x-external-user-id`), and per IP without one. */
  limit: number;
  /**
   * Shared ceiling for identified installations behind one IP. Church Wi-Fi
   * and carrier NAT put many guests on one address, so this must stay well
   * above `limit`.
   */
  ipLimit: number;
  maxBuckets?: number;
};

export type AnonymousWriteDimension = "ip" | "external_user";

export class AnonymousWriteRateLimiter {
  private readonly unidentifiedIpLimiter: BoundedFixedWindowRateLimiter;
  private readonly sharedIpLimiter: BoundedFixedWindowRateLimiter;
  private readonly identityLimiter: BoundedFixedWindowRateLimiter;

  constructor(options: AnonymousWriteRateLimiterOptions) {
    this.unidentifiedIpLimiter = new BoundedFixedWindowRateLimiter({
      windowMs: options.windowMs,
      limit: options.limit,
      maxBuckets: options.maxBuckets
    });
    this.sharedIpLimiter = new BoundedFixedWindowRateLimiter({
      windowMs: options.windowMs,
      limit: options.ipLimit,
      maxBuckets: options.maxBuckets
    });
    this.identityLimiter = new BoundedFixedWindowRateLimiter({
      windowMs: options.windowMs,
      limit: options.limit,
      maxBuckets: options.maxBuckets
    });
  }

  check(
    scope: AnonymousWriteScope,
    ipAddress: string,
    externalUserId: string | null,
    nowMs = Date.now()
  ): { decision: RateLimitDecision; dimension: AnonymousWriteDimension } {
    if (!externalUserId) {
      return {
        decision: this.unidentifiedIpLimiter.check(`${scope}:ip:${ipAddress}`, nowMs),
        dimension: "ip"
      };
    }
    const idDecision = this.identityLimiter.check(
      `${scope}:ext:${externalUserId}`,
      nowMs
    );
    if (!idDecision.allowed) {
      return { decision: idDecision, dimension: "external_user" };
    }
    const ipDecision = this.sharedIpLimiter.check(
      `${scope}:shared-ip:${ipAddress}`,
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

export function enforceAnonymousWriteRateLimit(
  request: FastifyRequest,
  reply: FastifyReply,
  limiter: AnonymousWriteRateLimiter | undefined,
  scope: AnonymousWriteScope
) {
  if (!limiter || request.member) {
    return;
  }
  const externalUserId = externalUserIdFromRequest(request);
  const result = limiter.check(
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
