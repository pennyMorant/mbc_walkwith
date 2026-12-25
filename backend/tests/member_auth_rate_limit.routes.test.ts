import { randomUUID } from "node:crypto";
import {
  memberAuthRegisterResponseSchema,
  memberAuthRequestCodeResponseSchema
} from "@mbc/api-contracts";
import { describe, expect, it, vi } from "vitest";

import { InMemoryMemberAuthRepository } from "../src/modules/members/auth/in-memory-member-auth.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

const password = "MemberPass123!";

function post(
  app: TestApp,
  action: string,
  payload: Record<string, unknown>,
  remoteAddress = "203.0.113.20"
) {
  return app.inject({
    method: "POST",
    url: `/v1/member/auth/${action}`,
    remoteAddress,
    payload
  });
}

function wrongLogin(app: TestApp, email: string, remoteAddress?: string) {
  return post(app, "login", { email, password: "wrong-password" }, remoteAddress);
}

describe("member authentication rate limits", () => {
  it("lets more members than one account's limit sign in from one address", async () => {
    const harness = await buildTestApp({
      memberAuthRateLimitPerWindow: 2,
      memberAuthRateLimitPerIp: 5
    });
    const { app } = harness;
    try {
      for (let member = 0; member < 5; member += 1) {
        const response = await wrongLogin(app, `wifi-${member}@example.com`);
        expect(response.statusCode).toBe(401);
      }
      const limited = await wrongLogin(app, "wifi-5@example.com");
      expect(limited.statusCode).toBe(429);
      expect(limited.headers["retry-after"]).toEqual(expect.any(String));
      expect(limited.json().error).toMatchObject({
        code: "member_auth_rate_limit_exceeded",
        category: "rate_limited",
        evidence: { action: "login", dimension: "ip", limit: 5 }
      });
    } finally {
      await harness.close();
    }
  });

  it("limits one account's password guesses from any address", async () => {
    const harness = await buildTestApp({ memberAuthRateLimitPerWindow: 2 });
    const { app } = harness;
    try {
      expect(
        (await wrongLogin(app, "guessed@example.com", "203.0.113.21"))
          .statusCode
      ).toBe(401);
      expect(
        (await wrongLogin(app, " Guessed@Example.com", "203.0.113.22"))
          .statusCode
      ).toBe(401);
      const limited = await wrongLogin(
        app,
        "guessed@example.com",
        "203.0.113.23"
      );
      expect(limited.statusCode).toBe(429);
      const { error } = limited.json();
      expect(error.evidence).toMatchObject({ dimension: "account", limit: 2 });
      expect(JSON.stringify(error)).not.toContain("guessed@");
    } finally {
      await harness.close();
    }
  });

  it("clears an account's counter once it signs in", async () => {
    const harness = await buildTestApp({ memberAuthRateLimitPerWindow: 2 });
    const { app } = harness;
    const email = "typo-member@example.com";
    try {
      await loginMember(app, { email, displayName: "Typo Member" });
      expect((await wrongLogin(app, email)).statusCode).toBe(401);
      const signedIn = await post(app, "login", {
        email,
        password
      });
      expect(signedIn.statusCode).toBe(200);
      expect((await wrongLogin(app, email)).statusCode).toBe(401);
      expect((await wrongLogin(app, email)).statusCode).toBe(401);
      expect((await wrongLogin(app, email)).statusCode).toBe(429);
    } finally {
      await harness.close();
    }
  });

  it("counts guesses at every registration code of one email together", async () => {
    const harness = await buildTestApp({ memberAuthRateLimitPerWindow: 2 });
    const { app } = harness;
    const challenge = async (email: string) => {
      const registration = expectResponseData(
        await post(app, "register", { email, password }),
        memberAuthRegisterResponseSchema,
        "rate limited registration"
      );
      if (registration.status !== "pending_email_verification") {
        throw new Error("registration did not ask for a code");
      }
      return registration.codeRequest.challengeId;
    };
    const guess = (challengeId: string) =>
      post(app, "verify-code", { challengeId, code: "000000" });
    try {
      const email = "code-guess@example.com";
      const first = await challenge(email);
      const second = await challenge(email);
      expect((await guess(first)).statusCode).toBe(401);
      expect((await guess(second)).statusCode).toBe(401);
      const limited = await guess(first);
      expect(limited.statusCode).toBe(429);
      expect(limited.json().error.evidence).toMatchObject({
        action: "verify_code",
        dimension: "account"
      });

      // Another member behind the same address can still verify.
      const other = await challenge("code-other@example.com");
      expect((await guess(other)).statusCode).toBe(401);
    } finally {
      await harness.close();
    }
  });

  it("limits password reset requests and codes per account", async () => {
    const harness = await buildTestApp({ memberAuthRateLimitPerWindow: 2 });
    const { app } = harness;
    const email = "reset-limit@example.com";
    const request = () => post(app, "password-reset/request", { email });
    try {
      await loginMember(app, { email, displayName: "Reset Member" });
      const { challengeId } = expectResponseData(
        await request(),
        memberAuthRequestCodeResponseSchema,
        "rate limited reset"
      );
      expect((await request()).statusCode).toBe(200);
      expect((await request()).statusCode).toBe(429);

      const confirm = (id: string) =>
        post(app, "password-reset/confirm", {
          challengeId: id,
          code: "000000",
          password
        });
      expect((await confirm(challengeId)).statusCode).toBe(401);
      expect((await confirm(challengeId)).statusCode).toBe(401);
      expect((await confirm(challengeId)).statusCode).toBe(429);
      // An unknown challenge belongs to no account: only the address counts.
      expect((await confirm(randomUUID())).statusCode).toBe(401);
    } finally {
      await harness.close();
    }
  });

  it("answers 429 with Retry-After once an email had its registration codes of the hour", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const email = "registration-codes@example.com";
    const register = () => post(app, "register", { email, password });
    try {
      for (let code = 0; code < 5; code += 1) {
        expect((await register()).statusCode).toBe(200);
      }
      const limited = await register();
      expect(limited.statusCode).toBe(429);
      expect(Number(limited.headers["retry-after"])).toBeGreaterThan(3500);
      expect(limited.json().error).toMatchObject({
        code: "member_auth_rate_limit_exceeded",
        evidence: { action: "register", dimension: "account", limit: 5 }
      });
      expect(JSON.stringify(limited.json())).not.toContain(email);
    } finally {
      await harness.close();
    }
  });

  it("answers 429 with Retry-After once an email had its reset codes of the hour", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const email = "reset-codes@example.com";
    try {
      await loginMember(app, { email, displayName: "Reset Codes Member" });
      const repository = vi.spyOn(
        InMemoryMemberAuthRepository.prototype,
        "requestPasswordResetCode"
      );
      repository.mockResolvedValueOnce({
        status: "limited",
        retryAt: new Date(Date.now() + 30 * 60_000)
      });
      const limited = await post(app, "password-reset/request", { email });
      expect(limited.statusCode).toBe(429);
      expect(Number(limited.headers["retry-after"])).toBeGreaterThan(1790);
      expect(limited.json().error).toMatchObject({
        code: "member_auth_rate_limit_exceeded",
        evidence: {
          action: "password_reset_request",
          dimension: "account",
          limit: 5
        }
      });
      expect(JSON.stringify(limited.json())).not.toContain(email);
    } finally {
      vi.restoreAllMocks();
      await harness.close();
    }
  });
});
