import type { FastifyReply, FastifyRequest } from "fastify";

import type { MemberAuthService } from "./member-auth.service.js";
import { memberAuthRequired } from "./member-auth-errors.js";

export function requireMember(authService: MemberAuthService) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    const token = bearerToken(request);
    if (!token) {
      throw memberAuthRequired();
    }
    await attachVerifiedMember(request, authService, token);
  };
}

/**
 * Routes that serve guests as well as members. A request without a bearer
 * token runs as a guest. A bearer token the backend rejects (invalid, expired,
 * revoked, or an inactive member) is ignored only on safe reads, so public
 * content stays readable after a cached session expires. Any other method
 * fails with the same 401 `requireMember` returns, so a member's write is never
 * stored under the installation's guest identity instead.
 */
export function optionalMember(authService: MemberAuthService) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    const token = bearerToken(request);
    if (!token) {
      return;
    }
    try {
      await attachVerifiedMember(request, authService, token);
    } catch (error) {
      if (isSafeMethod(request.method) && isUnauthenticatedMemberToken(error)) {
        return;
      }
      throw error;
    }
  };
}

async function attachVerifiedMember(
  request: FastifyRequest,
  authService: MemberAuthService,
  token: string
) {
  const verified = await authService.verifyAccessToken(token);
  request.member = verified.member;
  request.memberAccessToken = {
    tokenId: verified.tokenId,
    expiresAt: verified.expiresAt
  };
}

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

function isSafeMethod(method: string) {
  return safeMethods.has(method.toUpperCase());
}

function isUnauthenticatedMemberToken(
  error: unknown
): error is { statusCode: number } {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 401
  );
}

function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (typeof header !== "string") {
    return null;
  }
  const [scheme, token] = header.split(" ");
  return scheme?.toLowerCase() === "bearer" && token ? token : null;
}
