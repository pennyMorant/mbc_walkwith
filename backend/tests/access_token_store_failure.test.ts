import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";

import type { AdminAuthRepository } from "../src/modules/admin/auth/admin-auth.repository.js";
import { AdminAuthService } from "../src/modules/admin/auth/admin-auth.service.js";
import { AuditService } from "../src/modules/audit/audit.service.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { MemberAuthRepository } from "../src/modules/members/auth/member-auth.repository.js";
import { MemberAuthService } from "../src/modules/members/auth/member-auth.service.js";
import { InMemorySettingsRepository } from "../src/modules/settings/in-memory-settings.repository.js";
import { SettingsService } from "../src/modules/settings/settings.service.js";
import { testConfig } from "./route_test_harness.js";

// The session store being down is not the token being bad: verification
// rethrows the store's error, which the error handler answers as a retryable
// 500 (see optional_member_writes.routes.test.ts), so the App keeps the
// member signed in.

const storeDown = new Error("connection terminated unexpectedly");

function rejects() {
  return Promise.reject(storeDown);
}

function memberToken(overrides: jwt.SignOptions = {}) {
  return jwt.sign(
    { sub: "member-1", email: "m@example.com", type: "member_access" },
    testConfig.appUserAuthSecret,
    { expiresIn: 600, jwtid: "member-jti-1", ...overrides }
  );
}

function adminToken() {
  return jwt.sign(
    {
      sub: "admin-1",
      email: "a@example.com",
      name: "Admin",
      role: "super_admin",
      status: "active",
      type: "admin_access"
    },
    testConfig.authSecret,
    { expiresIn: 600, jwtid: "admin-jti-1" }
  );
}

function memberService(repository: Partial<MemberAuthRepository>) {
  return new MemberAuthService(
    testConfig,
    repository as MemberAuthRepository,
    new SettingsService(new InMemorySettingsRepository(), {
      assertPublicImageReference: async () => undefined
    }),
    new AuditService(new InMemoryAuditRepository())
  );
}

function adminService(repository: Partial<AdminAuthRepository>) {
  return new AdminAuthService(testConfig, repository as AdminAuthRepository);
}

describe("member access token verification", () => {
  it("rethrows a session store failure instead of rejecting the token", async () => {
    const service = memberService({ isSessionActive: rejects });

    await expect(service.verifyAccessToken(memberToken())).rejects.toBe(
      storeDown
    );
  });

  it("rethrows a member lookup failure instead of rejecting the token", async () => {
    const service = memberService({
      isSessionActive: async () => true,
      findMemberById: rejects
    });

    await expect(service.verifyAccessToken(memberToken())).rejects.toBe(
      storeDown
    );
  });

  it.each([
    ["a malformed token", "not-a-jwt"],
    ["an expired token", memberToken({ expiresIn: -60 })],
    ["a token not valid yet", memberToken({ notBefore: 600 })],
    ["a token whose payload is not JSON", tokenWithNonJsonPayload()]
  ])("still rejects %s with a 401 without touching the store", async (_, token) => {
    const service = memberService({ isSessionActive: rejects });

    await expect(service.verifyAccessToken(token)).rejects.toMatchObject({
      statusCode: 401,
      code: "member_session_invalid",
      evidence: { reason: "jwt_verify_failed" }
    });
  });
});

describe("admin access token verification", () => {
  it("rethrows a revocation store failure instead of rejecting the token", async () => {
    const service = adminService({ isAccessTokenRevoked: rejects });

    await expect(service.verifyAccessToken(adminToken())).rejects.toBe(
      storeDown
    );
  });

  it("rethrows a user lookup failure instead of rejecting the token", async () => {
    const service = adminService({
      isAccessTokenRevoked: async () => false,
      findUserById: rejects
    });

    await expect(service.verifyAccessToken(adminToken())).rejects.toBe(
      storeDown
    );
  });

  it.each([
    ["a malformed token", "not-a-jwt"],
    ["a token whose payload is not JSON", tokenWithNonJsonPayload()]
  ])("still rejects %s with a 401", async (_, token) => {
    const service = adminService({ isAccessTokenRevoked: rejects });

    await expect(service.verifyAccessToken(token)).rejects.toMatchObject({
      statusCode: 401,
      code: "admin_session_invalid",
      evidence: { reason: "jwt_verify_failed" }
    });
  });
});

// jsonwebtoken parses the payload of a token that declares `typ: JWT` before
// checking its signature, and throws a plain SyntaxError when it is not JSON.
function tokenWithNonJsonPayload(): string {
  const part = (value: string) => Buffer.from(value).toString("base64url");
  return [part('{"alg":"HS256","typ":"JWT"}'), part("x"), part("sig")].join(".");
}
