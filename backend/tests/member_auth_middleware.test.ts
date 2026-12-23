import type { FastifyReply, FastifyRequest } from "fastify";
import { describe, expect, it, vi } from "vitest";

import {
  optionalMember,
  requireMember
} from "../src/modules/members/auth/member-auth.middleware.js";
import {
  memberAccountInactive,
  memberSessionInvalid
} from "../src/modules/members/auth/member-auth-errors.js";
import type { MemberAuthService } from "../src/modules/members/auth/member-auth.service.js";
import { appError } from "../src/shared/http/app-error.js";

const validToken = "valid-member-token";
const expiredToken = "expired-member-token";
const inactiveToken = "inactive-member-token";
const brokenToken = "token-store-unavailable";

const member = {
  id: "member-optional-auth-1",
  displayName: "Optional Auth Member",
  status: "active"
};
const tokenExpiresAt = new Date("2026-12-31T00:00:00.000Z");

function fakeAuthService() {
  const verifyAccessToken = vi.fn(async (token: string) => {
    if (token === validToken) {
      return { member, tokenId: "jti-valid", expiresAt: tokenExpiresAt };
    }
    if (token === inactiveToken) {
      throw memberAccountInactive();
    }
    if (token === brokenToken) {
      throw appError({
        code: "member_session_store_failed",
        category: "internal_error",
        statusCode: 500,
        message: "Session store unavailable."
      });
    }
    throw memberSessionInvalid("Member session has expired.", "revoked");
  });
  return {
    service: { verifyAccessToken } as unknown as MemberAuthService,
    verifyAccessToken
  };
}

function fakeRequest(method: string, authorization?: string) {
  return {
    method,
    headers: authorization ? { authorization } : {}
  } as unknown as FastifyRequest;
}

const reply = {} as FastifyReply;
const writeMethods = ["POST", "PUT", "PATCH", "DELETE"];
const safeMethods = ["GET", "HEAD", "OPTIONS"];

async function caught(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected the pre-handler to reject the request");
}

describe("optionalMember", () => {
  it.each(writeMethods)(
    "rejects a %s that carries an expired token with the requireMember 401",
    async (method) => {
      const { service } = fakeAuthService();
      const request = fakeRequest(method, `Bearer ${expiredToken}`);

      const error = await caught(optionalMember(service)(request, reply));
      const required = await caught(
        requireMember(service)(fakeRequest(method, `Bearer ${expiredToken}`), reply)
      );

      expect(error).toMatchObject({
        statusCode: 401,
        code: "member_session_invalid",
        category: "authentication_required",
        sourceLayer: "feature",
        recoverable: true,
        retryable: false,
        nextAction: "sign_in",
        evidence: { reason: "revoked" }
      });
      expect(error).toMatchObject(required as object);
      expect(request.member).toBeUndefined();
      expect(request.memberAccessToken).toBeUndefined();
    }
  );

  it("rejects a write from an inactive member instead of running it as a guest", async () => {
    const { service } = fakeAuthService();
    const request = fakeRequest("PATCH", `Bearer ${inactiveToken}`);

    const error = await caught(optionalMember(service)(request, reply));

    expect(error).toMatchObject({
      statusCode: 401,
      code: "member_account_inactive",
      category: "authentication_required",
      nextAction: "sign_in"
    });
    expect(request.member).toBeUndefined();
  });

  it.each(safeMethods)(
    "lets a %s with an expired token continue as a guest",
    async (method) => {
      const { service, verifyAccessToken } = fakeAuthService();
      const request = fakeRequest(method, `Bearer ${expiredToken}`);

      await expect(optionalMember(service)(request, reply)).resolves.toBeUndefined();

      expect(verifyAccessToken).toHaveBeenCalledWith(expiredToken);
      expect(request.member).toBeUndefined();
      expect(request.memberAccessToken).toBeUndefined();
    }
  );

  it("treats the method case-insensitively when deciding a read is safe", async () => {
    const { service } = fakeAuthService();
    const read = fakeRequest("get", `Bearer ${expiredToken}`);
    const write = fakeRequest("post", `Bearer ${expiredToken}`);

    await expect(optionalMember(service)(read, reply)).resolves.toBeUndefined();
    await expect(optionalMember(service)(write, reply)).rejects.toMatchObject({
      statusCode: 401,
      code: "member_session_invalid"
    });
  });

  it.each([...writeMethods, ...safeMethods])(
    "runs a %s without a bearer token as a guest",
    async (method) => {
      const { service, verifyAccessToken } = fakeAuthService();
      const request = fakeRequest(method);

      await expect(optionalMember(service)(request, reply)).resolves.toBeUndefined();

      expect(verifyAccessToken).not.toHaveBeenCalled();
      expect(request.member).toBeUndefined();
    }
  );

  it("ignores an authorization header that is not a bearer token", async () => {
    const { service, verifyAccessToken } = fakeAuthService();
    const request = fakeRequest("POST", "Basic c3RhZ2luZzpwcm94eQ==");

    await expect(optionalMember(service)(request, reply)).resolves.toBeUndefined();

    expect(verifyAccessToken).not.toHaveBeenCalled();
    expect(request.member).toBeUndefined();
  });

  it.each(["POST", "GET"])(
    "attaches the member for a %s with a valid token",
    async (method) => {
      const { service } = fakeAuthService();
      const request = fakeRequest(method, `Bearer ${validToken}`);

      await optionalMember(service)(request, reply);

      expect(request.member).toBe(member);
      expect(request.memberAccessToken).toEqual({
        tokenId: "jti-valid",
        expiresAt: tokenExpiresAt
      });
    }
  );

  it.each(["GET", "POST"])(
    "does not hide a non-authentication failure on a %s",
    async (method) => {
      const { service } = fakeAuthService();
      const request = fakeRequest(method, `Bearer ${brokenToken}`);

      await expect(optionalMember(service)(request, reply)).rejects.toMatchObject({
        statusCode: 500,
        code: "member_session_store_failed"
      });
    }
  );
});

describe("requireMember", () => {
  it("rejects a request without a bearer token", async () => {
    const { service } = fakeAuthService();

    await expect(
      requireMember(service)(fakeRequest("GET"), reply)
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "member_auth_required",
      category: "authentication_required",
      nextAction: "sign_in"
    });
  });

  it("rejects an expired token on a read", async () => {
    const { service } = fakeAuthService();

    await expect(
      requireMember(service)(fakeRequest("GET", `Bearer ${expiredToken}`), reply)
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "member_session_invalid"
    });
  });
});
