import {
  memberAuthLoginResponseSchema,
  memberAuthRegisterResponseSchema,
  memberAuthRequestCodeResponseSchema,
  memberAuthVerifyCodeResponseSchema,
  memberRegistrationSettingsSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

describe("member registration and password reset routes", () => {
  it("uses admin-controlled registration settings for member registration", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);

    const defaultsResponse = await app.inject({
      method: "GET",
      url: "/v1/member/auth/registration-settings"
    });
    expect(defaultsResponse.statusCode).toBe(200);
    const defaults = expectResponseData(
      defaultsResponse,
      memberRegistrationSettingsSchema,
      "member registration settings"
    );
    expect(defaults).toMatchObject({
      mode: "open",
      requireEmailVerification: true,
      requireAdminApproval: false
    });

    const codeRegistrationResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "code-register@example.com",
        displayName: "Code Register",
        password: "MemberPass123!"
      }
    });
    expect(codeRegistrationResponse.statusCode).toBe(200);
    const codeRegistration = expectResponseData(
      codeRegistrationResponse,
      memberAuthRegisterResponseSchema,
      "member code registration"
    );
    expect(codeRegistration.status).toBe("pending_email_verification");
    if (codeRegistration.status !== "pending_email_verification") {
      throw new Error("member registration did not return code request");
    }
    const codeRegistrationDevCode = codeRegistration.codeRequest.devCode;
    expect(codeRegistrationDevCode).toEqual(expect.any(String));
    if (!codeRegistrationDevCode) {
      throw new Error("member registration missing dev code in test mode");
    }

    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/member.requireAdminApproval",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: true
      }
    });

    const approvalRegistrationResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "approval-register@example.com",
        displayName: "Approval Register",
        password: "MemberPass123!"
      }
    });
    expect(approvalRegistrationResponse.statusCode).toBe(200);
    const approvalRegistration = expectResponseData(
      approvalRegistrationResponse,
      memberAuthRegisterResponseSchema,
      "member approval registration"
    );
    expect(approvalRegistration.status).toBe("pending_email_verification");
    if (approvalRegistration.status !== "pending_email_verification") {
      throw new Error("approval registration did not return code request");
    }
    const approvalDevCode = approvalRegistration.codeRequest.devCode;
    expect(approvalDevCode).toEqual(expect.any(String));
    if (!approvalDevCode) {
      throw new Error("member approval registration missing devCode");
    }
    const approvalVerifyResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/verify-code",
      payload: {
        challengeId: approvalRegistration.codeRequest.challengeId,
        code: approvalDevCode,
        displayName: "Approval Register"
      }
    });
    expect(approvalVerifyResponse.statusCode).toBe(200);
    const approvalVerify = expectResponseData(
      approvalVerifyResponse,
      memberAuthVerifyCodeResponseSchema,
      "member approval verification"
    );
    expect(approvalVerify).toMatchObject({
      status: "pending_approval"
    });

    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/member.requireAdminApproval",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: false
      }
    });

    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/member.requireEmailVerification",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: false
      }
    });

    const directRegistrationResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "direct-register@example.com",
        password: "MemberPass123!"
      }
    });
    expect(directRegistrationResponse.statusCode).toBe(200);
    const directRegistration = expectResponseData(
      directRegistrationResponse,
      memberAuthRegisterResponseSchema,
      "member direct registration"
    );
    expect(directRegistration.status).toBe("signed_in");
    if (directRegistration.status !== "signed_in") {
      throw new Error("member direct registration did not sign in");
    }
    expect(directRegistration.session.member.email).toBe(
      "direct-register@example.com"
    );
    expect(directRegistration.session.member.displayName).toBe(
      "direct-register"
    );

    const directLoginResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/login",
      payload: {
        email: "direct-register@example.com",
        password: "MemberPass123!"
      }
    });
    expect(directLoginResponse.statusCode).toBe(200);
    const directLogin = expectResponseData(
      directLoginResponse,
      memberAuthLoginResponseSchema,
      "member direct password login"
    );
    expect(directLogin.member.email).toBe("direct-register@example.com");

    const duplicatePublicRegistrationResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "direct-register@example.com",
        password: "AnotherPass123!"
      }
    });
    expect(duplicatePublicRegistrationResponse.statusCode).toBe(409);
    expect(duplicatePublicRegistrationResponse.json().error).toMatchObject({
      code: "member_registration_unavailable",
      category: "state_conflict",
      evidence: {}
    });
    expect(
      JSON.stringify(duplicatePublicRegistrationResponse.json().error)
    ).not.toContain("direct-register@example.com");

    const concurrentRegistrations = await Promise.all([
      app.inject({
        method: "POST",
        url: "/v1/member/auth/register",
        payload: {
          email: "concurrent-register@example.com",
          password: "MemberPass123!"
        }
      }),
      app.inject({
        method: "POST",
        url: "/v1/member/auth/register",
        payload: {
          email: "concurrent-register@example.com",
          password: "MemberPass123!"
        }
      })
    ]);
    expect(concurrentRegistrations.map((response) => response.statusCode).sort())
      .toEqual([200, 409]);
    const concurrentConflict = concurrentRegistrations.find(
      (response) => response.statusCode === 409
    );
    expect(concurrentConflict?.json().error).toMatchObject({
      code: "member_registration_unavailable",
      evidence: {}
    });

    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/member.registrationMode",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: "closed"
      }
    });

    const closedRegistrationResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "closed-register@example.com",
        displayName: "Closed Register",
        password: "MemberPass123!"
      }
    });
    expect(closedRegistrationResponse.statusCode).toBe(403);
    expect(closedRegistrationResponse.json().error).toMatchObject({
      code: "member_registration_closed",
      category: "permission_denied",
      sourceLayer: "feature",
      nextAction: "contact_admin",
      evidence: {
        mode: "closed"
      }
    });

    const closedChallengeResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/verify-code",
      payload: {
        challengeId: codeRegistration.codeRequest.challengeId,
        code: codeRegistrationDevCode
      }
    });
    expect(closedChallengeResponse.statusCode).toBe(403);

    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/member.registrationMode",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      payload: {
        value: "open"
      }
    });
    const reopenedChallengeResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/verify-code",
      payload: {
        challengeId: codeRegistration.codeRequest.challengeId,
        code: codeRegistrationDevCode
      }
    });
    expect(reopenedChallengeResponse.statusCode).toBe(200);
    expectResponseData(
      reopenedChallengeResponse,
      memberAuthVerifyCodeResponseSchema,
      "member challenge after registration reopens"
    );

    await harness.close();
  });

  it("resets a password through a one-time challenge and revokes old sessions", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminAccessToken } = await login(app);

    await app.inject({
      method: "PATCH",
      url: "/v1/admin/settings/member.requireEmailVerification",
      headers: { authorization: `Bearer ${adminAccessToken}` },
      payload: { value: false }
    });
    const registrationResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "password-reset@example.com",
        password: "MemberPass123!"
      }
    });
    const registration = expectResponseData(
      registrationResponse,
      memberAuthRegisterResponseSchema,
      "member registration before password reset"
    );
    if (registration.status !== "signed_in") {
      throw new Error("member registration did not create a session");
    }
    const accessToken = registration.session.accessToken;

    const resetResponses = await Promise.all(
      Array.from({ length: 3 }, () =>
        app.inject({
          method: "POST",
          url: "/v1/member/auth/password-reset/request",
          payload: { email: "password-reset@example.com" }
        })
      )
    );
    expect(resetResponses.map((response) => response.statusCode)).toEqual([
      200,
      200,
      200
    ]);
    const resetRequests = resetResponses.map((response) =>
      expectResponseData(
        response,
        memberAuthRequestCodeResponseSchema,
        "member password reset request"
      )
    );
    expect(new Set(resetRequests.map((request) => request.challengeId)).size).toBe(1);
    const resetRequest = resetRequests.find((request) => request.devCode != null);
    if (!resetRequest) {
      throw new Error("password reset request did not expose a test code");
    }
    expect(resetRequest.devCode).toEqual(expect.any(String));

    const confirmResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/password-reset/confirm",
      payload: {
        challengeId: resetRequest.challengeId,
        code: resetRequest.devCode,
        password: "ReplacementPass123!"
      }
    });
    expect(confirmResponse.statusCode).toBe(200);
    expect(confirmResponse.json().data).toEqual({ accepted: true });

    const previousSessionResponse = await app.inject({
      method: "GET",
      url: "/v1/member/auth/me",
      headers: { authorization: `Bearer ${accessToken}` }
    });
    expect(previousSessionResponse.statusCode).toBe(401);

    const newLoginResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/login",
      payload: {
        email: "password-reset@example.com",
        password: "ReplacementPass123!"
      }
    });
    expect(newLoginResponse.statusCode).toBe(200);

    const unknownResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/password-reset/request",
      payload: { email: "unknown-reset@example.com" }
    });
    expect(unknownResponse.statusCode).toBe(200);
    expect(unknownResponse.json().data).toMatchObject({
      accepted: true,
      delivery: "email"
    });
    const newlyRegisteredResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "unknown-reset@example.com",
        password: "MemberPass123!"
      }
    });
    expect(newlyRegisteredResponse.statusCode).toBe(200);
    const newlyRegisteredResetResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/password-reset/request",
      payload: { email: "unknown-reset@example.com" }
    });
    const newlyRegisteredReset = expectResponseData(
      newlyRegisteredResetResponse,
      memberAuthRequestCodeResponseSchema,
      "newly registered member password reset request"
    );
    expect(newlyRegisteredReset.devCode).toEqual(expect.any(String));
    await harness.close();
  });

  it("locks an email verification challenge after five invalid attempts", async () => {
    const harness = await buildTestApp();
    const { app } = harness;

    const registerResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "verification-attempts@example.com",
        password: "MemberPass123!"
      }
    });
    expect(registerResponse.statusCode).toBe(200);
    const registration = expectResponseData(
      registerResponse,
      memberAuthRegisterResponseSchema,
      "member registration before verification attempt limit"
    );
    expect(registration.status).toBe("pending_email_verification");
    if (registration.status !== "pending_email_verification") {
      throw new Error("member registration did not return a verification code");
    }
    const devCode = registration.codeRequest.devCode;
    expect(devCode).toEqual(expect.any(String));
    if (!devCode) {
      throw new Error("member registration did not return dev code in test mode");
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/member/auth/verify-code",
        payload: {
          challengeId: registration.codeRequest.challengeId,
          code: "000000"
        }
      });
      expect(response.statusCode).toBe(401);
      expect(response.json().error).toMatchObject({
        code: "member_login_code_invalid"
      });
    }

    const correctCodeAfterLockResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/verify-code",
      payload: {
        challengeId: registration.codeRequest.challengeId,
        code: devCode
      }
    });
    expect(correctCodeAfterLockResponse.statusCode).toBe(401);
    expect(correctCodeAfterLockResponse.json().error).toMatchObject({
      code: "member_login_code_invalid"
    });

    await harness.close();
  });

  it("consumes a valid registration challenge exactly once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const registerResponse = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "single-consume@example.com",
        password: "MemberPass123!"
      }
    });
    const registration = expectResponseData(
      registerResponse,
      memberAuthRegisterResponseSchema,
      "single consume member registration"
    );
    if (registration.status !== "pending_email_verification") {
      throw new Error("single consume registration did not return code request");
    }
    const devCode = registration.codeRequest.devCode;
    if (!devCode) {
      throw new Error("single consume registration missing dev code");
    }

    const responses = await Promise.all([
      app.inject({
        method: "POST",
        url: "/v1/member/auth/verify-code",
        payload: {
          challengeId: registration.codeRequest.challengeId,
          code: devCode
        }
      }),
      app.inject({
        method: "POST",
        url: "/v1/member/auth/verify-code",
        payload: {
          challengeId: registration.codeRequest.challengeId,
          code: devCode
        }
      })
    ]);

    expect(responses.map((response) => response.statusCode).sort()).toEqual([
      200,
      401
    ]);
    expect(
      responses.find((response) => response.statusCode === 401)?.json().error
    ).toMatchObject({ code: "member_login_code_invalid" });
    await harness.close();
  });

  it("refuses production email verification without a delivery provider", async () => {
    const harness = await buildTestApp({ nodeEnv: "production" });
    const { app } = harness;

    const response = await app.inject({
      method: "POST",
      url: "/v1/member/auth/register",
      payload: {
        email: "missing-email-provider@example.com",
        password: "MemberPass123!"
      }
    });

    expect(response.statusCode).toBe(503);
    expect(response.json().error).toMatchObject({
      code: "member_email_verification_unavailable",
      category: "configuration_missing",
      sourceLayer: "capability",
      nextAction: "contact_admin"
    });

    await harness.close();
  });
});
